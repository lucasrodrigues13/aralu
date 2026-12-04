using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>
/// GET /api/v1/arquivos/{id} exige a permissão do recurso a que o arquivo pertence (contrato, comprovante,
/// anexo de tarefa, foto de cliente...). Quem não tem o módulo recebe 404, igual a um id que não existe.
/// </summary>
[Collection(ColecaoApi.Nome)]
public class ArquivosPermissaoModuloTests
{
    private const string Senha = "ceu-de-junho-42";
    private static readonly string[] Modulos = ["Clientes", "Eventos", "Convidados", "Tarefas", "Agenda", "Funil", "OrcamentosContratos", "Financeiro", "Fornecedores", "Modelos"];
    private readonly BancoFixture _banco;

    public ArquivosPermissaoModuloTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Contrato_em_word_so_abre_para_quem_tem_o_modulo_de_contratos()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var documentoId = await GerarContratoEmWord(dono);

        var semModulo = await Convidar(dono, Modulos.Except(["OrcamentosContratos"]).ToArray());
        var comModulo = await Convidar(dono, ["OrcamentosContratos"]);

        await AssertAbre(dono, documentoId, "word");
        await AssertAbre(comModulo, documentoId, "word");
        await AssertNaoExiste(semModulo, documentoId);
        await AssertNaoExiste(outra, documentoId);
    }

    [Fact]
    public async Task Comprovante_de_parcela_so_abre_para_quem_tem_o_modulo_financeiro()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var (eventoId, pagamentoId) = await EventoComParcelas(dono);
        var parcelaId = (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/dinheiro")))
            .GetProperty("pagamentosFornecedores")[0].GetProperty("parcelas")[0].GetProperty("id").GetGuid();
        var enviado = await Ler(await dono.PostAsync($"/api/v1/eventos/{eventoId}/dinheiro/pagamentos/{pagamentoId}/parcelas/{parcelaId}/comprovante", Pdf("recibo.pdf")));
        var arquivoId = enviado.GetProperty("pagamentosFornecedores")[0].GetProperty("parcelas")[0].GetProperty("comprovante").GetProperty("arquivoId").GetGuid();

        var semModulo = await Convidar(dono, Modulos.Except(["Financeiro"]).ToArray());
        var comModulo = await Convidar(dono, ["Financeiro"]);

        await AssertAbre(dono, arquivoId, "pdf");
        await AssertAbre(comModulo, arquivoId, "pdf");
        await AssertNaoExiste(semModulo, arquivoId);
        await AssertNaoExiste(outra, arquivoId);
    }

    [Fact]
    public async Task Anexo_de_tarefa_so_abre_para_quem_tem_o_modulo_de_tarefas()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var eventoId = (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Ivo", segundoNome = "Lu" }))).GetProperty("id").GetGuid();
        var tarefaId = (await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Contratar buffet" }))).GetProperty("id").GetGuid();
        var comAnexo = await Ler(await dono.PostAsync($"/api/v1/tarefas/{tarefaId}/anexos", Pdf("orcamento.pdf")));
        var arquivoId = comAnexo.GetProperty("anexos")[0].GetProperty("arquivoId").GetGuid();

        var semModulo = await Convidar(dono, Modulos.Except(["Tarefas"]).ToArray());
        var comModulo = await Convidar(dono, ["Tarefas"]);

        await AssertAbre(dono, arquivoId, "pdf");
        await AssertAbre(comModulo, arquivoId, "pdf");
        await AssertNaoExiste(semModulo, arquivoId);
        await AssertNaoExiste(outra, arquivoId);
    }

    [Fact]
    public async Task Foto_de_cliente_so_abre_para_quem_tem_o_modulo_de_clientes()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var clienteId = (await Ler(await dono.PostAsJsonAsync("/api/v1/clientes", new
        {
            nome = "Cliente Foto",
            papel = "Noiva",
            email = $"cliente-{Guid.NewGuid():N}@aralu.test",
            celular = "11988887777",
        }))).GetProperty("id").GetGuid();
        var arquivoId = (await Ler(await dono.PostAsync($"/api/v1/clientes/{clienteId}/foto", Imagem()))).GetProperty("imagemId").GetGuid();

        var semModulo = await Convidar(dono, Modulos.Except(["Clientes"]).ToArray());
        var comModulo = await Convidar(dono, ["Clientes"]);

        await AssertAbre(dono, arquivoId, "jpeg");
        await AssertAbre(comModulo, arquivoId, "jpeg");
        await AssertNaoExiste(semModulo, arquivoId);
        await AssertNaoExiste(outra, arquivoId);
    }

    [Fact]
    public async Task Foto_do_perfil_da_assessoria_abre_para_qualquer_membro_da_conta()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var arquivoId = (await Ler(await dono.PostAsync("/api/v1/perfil/foto", Imagem()))).GetProperty("imagemId").GetGuid();

        var semModulos = await Convidar(dono, ["Agenda"]);

        await AssertAbre(dono, arquivoId, "jpeg");
        await AssertAbre(semModulos, arquivoId, "jpeg");
        await AssertNaoExiste(outra, arquivoId);
    }

    [Fact]
    public async Task Modelo_de_contrato_da_conta_e_so_do_dono_mesmo_para_assistente_com_todos_os_modulos()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var wordId = await EnviarWord(dono);
        await Ler(await dono.PostAsJsonAsync("/api/v1/contratos", new { nome = "Modelo Word", formato = "word", wordArquivoId = wordId }));

        var todos = await Convidar(dono, Modulos);

        await AssertAbre(dono, wordId, "word");
        await AssertNaoExiste(todos, wordId);
        await AssertNaoExiste(outra, wordId);
    }

    /// <summary>
    /// Fluxo de propósito (ContratoFunilServico.CriarAsync): a logo do modelo de contrato da conta (rota só da dona) é
    /// copiada, com o mesmo ArquivoId, para o contrato do funil (módulo Orçamentos e contratos). A assistente que vê o
    /// contrato precisa ver a logo; por isso basta ter permissão em um dos recursos que apontam para o arquivo.
    /// </summary>
    [Fact]
    public async Task Logo_copiada_do_modelo_para_o_contrato_do_funil_abre_para_quem_ve_o_contrato()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var modelo = await Ler(await dono.PostAsJsonAsync("/api/v1/contratos", new { nome = "Modelo com logo", texto = "Contrato de {{contratante_nome}}" }));
        var logoId = (await Ler(await dono.PostAsync($"/api/v1/contratos/{modelo.GetProperty("id").GetGuid()}/logo", Imagem()))).GetProperty("arquivoId").GetGuid();

        var oportunidade = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Casamento Lia",
            estagio = "Contato inicial",
            contatos = new[] { new { nome = "Lia", telefone = "11999990000" } },
            contratante = ContratanteDeTeste.Completo,
        }));
        var oportunidadeId = oportunidade.GetProperty("id").GetGuid();
        var proposta = await Ler(await dono.PostAsJsonAsync("/api/v1/orcamentos-funil", new { oportunidadeId, conteudo = "Proposta", valor = 5000 }));
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/orcamentos-funil/{proposta.GetProperty("id").GetGuid()}/responder", new { tipo = "Aceitar" })).StatusCode);
        var contrato = await Ler(await dono.PostAsJsonAsync("/api/v1/contratos-funil", new { oportunidadeId, modeloId = modelo.GetProperty("id").GetGuid() }));
        Assert.Equal(logoId, contrato.GetProperty("logoArquivoId").GetGuid());

        var comModulo = await Convidar(dono, ["OrcamentosContratos"]);
        var semModulo = await Convidar(dono, Modulos.Except(["OrcamentosContratos"]).ToArray());

        await AssertAbre(dono, logoId, "jpeg");
        await AssertAbre(comModulo, logoId, "jpeg");
        await AssertNaoExiste(semModulo, logoId);
        await AssertNaoExiste(outra, logoId);
    }

    /// <summary>
    /// Cópia assinada por fora da Aralu, anexada ao contrato do funil: anexar no contrato em andamento o marca como
    /// assinado, a troca apaga o arquivo anterior, remover não desfaz a assinatura e o cancelado não recebe arquivo.
    /// </summary>
    [Fact]
    public async Task Arquivo_assinado_do_contrato_do_funil_segue_o_contrato_e_o_modulo_de_contratos()
    {
        var dono = await EntrarOrganizer();
        var outra = await EntrarOrganizer();
        var oportunidade = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Casamento Nina",
            estagio = "Contato inicial",
            contatos = new[] { new { nome = "Nina", telefone = "11999990000" } },
            contratante = ContratanteDeTeste.Completo,
        }));
        var oportunidadeId = oportunidade.GetProperty("id").GetGuid();
        var proposta = await Ler(await dono.PostAsJsonAsync("/api/v1/orcamentos-funil", new { oportunidadeId, conteudo = "Proposta", valor = 5000 }));
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/orcamentos-funil/{proposta.GetProperty("id").GetGuid()}/responder", new { tipo = "Aceitar" })).StatusCode);
        var contrato = await Ler(await dono.PostAsJsonAsync("/api/v1/contratos-funil", new { oportunidadeId, conteudo = "Contrato" }));
        var url = $"/api/v1/contratos-funil/{contrato.GetProperty("id").GetGuid()}/arquivo-assinado";
        Assert.Equal(JsonValueKind.Null, contrato.GetProperty("arquivoAssinado").ValueKind);

        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsync(url, Pdf("alheio.pdf"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsync(url, new MultipartFormDataContent { { new ByteArrayContent(Encoding.ASCII.GetBytes("texto")), "arquivo", "nota.txt" } })).StatusCode);

        var anexado = await Ler(await dono.PostAsync(url, Pdf("assinado.pdf")));
        Assert.Equal("Assinado", anexado.GetProperty("situacao").GetString());
        Assert.NotEqual(JsonValueKind.Null, anexado.GetProperty("assinadoEm").ValueKind);
        Assert.Equal("assinado.pdf", anexado.GetProperty("arquivoAssinado").GetProperty("nome").GetString());
        var arquivoId = anexado.GetProperty("arquivoAssinado").GetProperty("arquivoId").GetGuid();

        var comModulo = await Convidar(dono, ["OrcamentosContratos"]);
        var semModulo = await Convidar(dono, Modulos.Except(["OrcamentosContratos"]).ToArray());
        await AssertAbre(dono, arquivoId, "pdf");
        await AssertAbre(comModulo, arquivoId, "pdf");
        await AssertNaoExiste(semModulo, arquivoId);
        await AssertNaoExiste(outra, arquivoId);

        var trocado = await Ler(await dono.PostAsync(url, Pdf("assinado-v2.pdf")));
        var novoId = trocado.GetProperty("arquivoAssinado").GetProperty("arquivoId").GetGuid();
        Assert.NotEqual(arquivoId, novoId);
        await AssertNaoExiste(dono, arquivoId);
        await AssertAbre(dono, novoId, "pdf");

        var removido = await Ler(await dono.DeleteAsync(url));
        Assert.Equal(JsonValueKind.Null, removido.GetProperty("arquivoAssinado").ValueKind);
        Assert.Equal("Assinado", removido.GetProperty("situacao").GetString());
        await AssertNaoExiste(dono, novoId);
        Assert.Equal(HttpStatusCode.NotFound, (await dono.DeleteAsync(url)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsync(url.Replace("/arquivo-assinado", "/cancelar"), null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsync(url, Pdf("tarde.pdf"))).StatusCode);
    }

    private static async Task AssertAbre(HttpClient cliente, Guid arquivoId, string tipo)
    {
        var resposta = await cliente.GetAsync($"/api/v1/arquivos/{arquivoId}");
        Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
        Assert.Contains(tipo, resposta.Content.Headers.ContentType?.MediaType ?? "", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>404 com o mesmo corpo de um id que nunca existiu: a recusa não revela que o arquivo existe.</summary>
    private static async Task AssertNaoExiste(HttpClient cliente, Guid arquivoId)
    {
        var recusa = await cliente.GetAsync($"/api/v1/arquivos/{arquivoId}");
        var inexistente = await cliente.GetAsync($"/api/v1/arquivos/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, inexistente.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, recusa.StatusCode);
        Assert.Equal(await inexistente.Content.ReadAsStringAsync(), await recusa.Content.ReadAsStringAsync());
    }

    private async Task<Guid> GerarContratoEmWord(HttpClient dono)
    {
        var wordId = await EnviarWord(dono);
        var modelo = await Ler(await dono.PostAsJsonAsync("/api/v1/contratos", new { nome = "Modelo Word", formato = "word", wordArquivoId = wordId }));
        var oportunidade = await Ler(await dono.PostAsJsonAsync("/api/v1/oportunidades", new
        {
            nome = "Casamento Bia",
            estagio = "Contato inicial",
            contatos = new[] { new { nome = "Bia", telefone = "11999990000" } },
            contratante = ContratanteDeTeste.Completo,
        }));
        var oportunidadeId = oportunidade.GetProperty("id").GetGuid();
        var proposta = await Ler(await dono.PostAsJsonAsync("/api/v1/orcamentos-funil", new { oportunidadeId, conteudo = "Proposta", valor = 5000 }));
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/orcamentos-funil/{proposta.GetProperty("id").GetGuid()}/responder", new { tipo = "Aceitar" })).StatusCode);
        var contrato = await Ler(await dono.PostAsJsonAsync("/api/v1/contratos-funil", new { oportunidadeId, modeloId = modelo.GetProperty("id").GetGuid() }));
        return contrato.GetProperty("documentoArquivoId").GetGuid();
    }

    private static async Task<Guid> EnviarWord(HttpClient dono)
    {
        using var memoria = new MemoryStream();
        using (var zip = new ZipArchive(memoria, ZipArchiveMode.Create, leaveOpen: true))
        {
            var entrada = zip.CreateEntry("word/document.xml");
            await using var escrita = new StreamWriter(entrada.Open(), new UTF8Encoding(false));
            await escrita.WriteAsync("""<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Contrato de {{contratante_nome}}</w:t></w:r></w:p></w:body></w:document>""");
        }

        using var conteudo = new MultipartFormDataContent { { new ByteArrayContent(memoria.ToArray()), "arquivo", "modelo.docx" } };
        return (await Ler(await dono.PostAsync("/api/v1/contratos/word", conteudo))).GetProperty("arquivoId").GetGuid();
    }

    private static MultipartFormDataContent Pdf(string nome) =>
        new() { { new ByteArrayContent(Encoding.ASCII.GetBytes("%PDF-1.4\n%%EOF")), "arquivo", nome } };

    private static MultipartFormDataContent Imagem()
    {
        var arquivo = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xD9]);
        arquivo.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        return new MultipartFormDataContent { { arquivo, "arquivo", "foto.jpg" } };
    }

    private static async Task<(Guid EventoId, Guid PagamentoId)> EventoComParcelas(HttpClient dono)
    {
        var eventoId = (await Ler(await dono.PostAsJsonAsync("/api/v1/eventos", new { tipo = "Casamento", primeiroNome = "Gil", segundoNome = "Ana" }))).GetProperty("id").GetGuid();
        var servicoConta = await Ler(await dono.PostAsJsonAsync("/api/v1/servicos-conta", new { nome = $"Serviço {Guid.NewGuid():N}" }));
        var fornecedor = await Ler(await dono.PostAsJsonAsync("/api/v1/fornecedores", new
        {
            nome = "Fornecedor Teste",
            servicoContaIds = new[] { servicoConta.GetProperty("id").GetGuid() },
            emails = new[] { new { endereco = "forn@exemplo.com" } },
            telefones = new[] { new { numero = "11999990000", movel = true } },
        }));
        var comServico = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/servicos", new { nome = "Banda" }));
        var servicoId = comServico.GetProperty("servicos").EnumerateArray().Single(item => item.GetProperty("nome").GetString() == "Banda").GetProperty("id").GetGuid();
        var comFornecedor = await Ler(await dono.PostAsJsonAsync(
            $"/api/v1/eventos/{eventoId}/servicos/{servicoId}/fornecedores",
            new { fornecedorId = fornecedor.GetProperty("id").GetGuid(), etapa = "Orcamento" }));
        var vinculoId = comFornecedor.GetProperty("servicos").EnumerateArray()
            .Single(item => item.GetProperty("id").GetGuid() == servicoId)
            .GetProperty("fornecedores").EnumerateArray().Single().GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/servicos/{servicoId}/fornecedores/{vinculoId}/contratar", new { valor = 4000 })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dono.PutAsJsonAsync(
            $"/api/v1/eventos/{eventoId}/dinheiro/pagamentos/{vinculoId}/parcelamento",
            new { quantidadeParcelas = 2, primeiraParcela = "2026-12-10", comEntrada = false })).StatusCode);
        return (eventoId, vinculoId);
    }

    /// <summary>Assistente da conta num grupo que vê todos os eventos e tem só os módulos indicados (ver, editar e excluir).</summary>
    private async Task<HttpClient> Convidar(HttpClient dono, string[] modulos)
    {
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = true,
            permissoes = modulos.Select(modulo => new { modulo, ver = true, editar = true, excluir = true }).ToArray(),
        }));
        await Ler(await dono.PostAsJsonAsync("/api/v1/equipe", new
        {
            nome = "Ana Assistente",
            email,
            tipo = "Membro",
            grupoId = grupo.GetProperty("id").GetGuid(),
        }));
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "texto");
        var link = mensagem.Corpo[mensagem.Corpo.IndexOf("http", StringComparison.Ordinal)..].Trim();
        var query = QueryHelpers.ParseQuery(new Uri(link).Query);
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/aceitar-convite", new
        {
            usuarioId = query["usuarioId"].ToString(),
            token = query["token"].ToString(),
            senha = Senha,
            confirmacao = Senha,
        })).StatusCode);
        var entrada = await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        Assert.Equal(HttpStatusCode.OK, entrada.StatusCode);
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        Assert.Contains("Assistant", sessao!.Papeis);
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.Token);
        return cliente;
    }

    private async Task<HttpClient> EntrarOrganizer()
    {
        var email = $"org-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "confirmacao");
        var query = QueryHelpers.ParseQuery(new Uri(mensagem.Corpo).Query);
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new
        {
            usuarioId = query["usuarioId"].ToString(),
            token = query["token"].ToString(),
        })).StatusCode);
        var entrada = await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha });
        var sessao = await entrada.Content.ReadFromJsonAsync<Sessao>();
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao!.Token);
        return cliente;
    }

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.True(resposta.IsSuccessStatusCode, texto);
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }

    private sealed record Sessao(string Token, string Email, string[] Papeis);
}
