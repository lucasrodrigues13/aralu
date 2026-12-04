using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Project.Api.Conta;
using Project.Infrastructure.Conta;
using Project.Infrastructure.Persistencia;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>
/// SPEC-084: modelos globais. O Admin monta o modelo operando como a conta vitrine e publica; a assinante vê e clona,
/// nunca edita o original, e o clone não guarda nenhuma referência à vitrine.
/// </summary>
[Collection(ColecaoApi.Nome)]
public class ModelosGlobaisTests
{
    private const string Senha = "ceu-de-junho-42";
    private readonly BancoFixture _banco;

    public ModelosGlobaisTests(BancoFixture banco) => _banco = banco;

    public static TheoryData<string, string, string, string> Bibliotecas => new()
    {
        // tipo, rota da conta, campo do nome, corpo (o nome entra em {0})
        { "briefing", "/api/v1/modelos-briefing", "nome", """{"nome":"{0}","secoes":[{"titulo":"Casal","perguntas":[{"enunciado":"Como se conheceram?"}]}]}""" },
        { "roteiro", "/api/v1/modelos-roteiro", "nome", """{"nome":"{0}","secoes":[{"titulo":"Entrada","itens":[{"texto":"Padrinhos"}]}]}""" },
        { "cronograma", "/api/v1/modelos-cronograma", "titulo", """{"titulo":"{0}","itens":[{"rotulo":"Chegada da equipe"}]}""" },
        { "mensagem", "/api/v1/modelos-mensagens", "nome", """{"nome":"{0}","texto":"Olá, {{nome_convidados}}!"}""" },
        { "servico-funil", "/api/v1/modelos-servicos-funil", "nome", """{"nome":"{0}","descricao":"Dia do evento","valor":3500}""" },
    };

    [Theory]
    [MemberData(nameof(Bibliotecas))]
    public async Task Assinante_ve_e_clona_o_publicado_e_nunca_edita_o_original(string tipo, string rota, string campoNome, string corpo)
    {
        var (admin, vitrine) = await EntrarAdmin();
        var dona = await Entrar();
        var outra = await Entrar();
        var nome = $"Global {tipo} {Guid.NewGuid():N}"[..30];
        var id = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, rota, Json(corpo.Replace("{0}", nome))))).GetProperty("id").GetGuid();

        // Rascunho: não aparece, não abre e não clona.
        Assert.DoesNotContain(await Publicados(dona, tipo), item => item.GetProperty("id").GetGuid() == id);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/modelos-globais/{tipo}/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.PostAsync($"/api/v1/modelos-globais/{tipo}/{id}/clonar", null)).StatusCode);

        // Só o Admin publica.
        Assert.Equal(HttpStatusCode.Forbidden, (await dona.PutAsJsonAsync($"/api/v1/admin/modelos-globais/{tipo}/{id}", new { descricao = "x" })).StatusCode);
        var publicado = await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/{tipo}/{id}", new { descricao = "Para começar rápido" }));
        Assert.True(publicado.GetProperty("publicado").GetBoolean());

        var naLista = (await Publicados(dona, tipo)).Single(item => item.GetProperty("id").GetGuid() == id);
        Assert.Equal(nome, naLista.GetProperty("nome").GetString());
        Assert.Equal("Para começar rápido", naLista.GetProperty("descricao").GetString());
        Assert.Equal(nome, (await Ler(await dona.GetAsync($"/api/v1/modelos-globais/{tipo}/{id}"))).GetProperty(campoNome).GetString());

        // O original não é da conta dela: as rotas comuns não o enxergam.
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"{rota}/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.PutAsync($"{rota}/{id}", Json(corpo.Replace("{0}", "Invadido")))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.DeleteAsync($"{rota}/{id}")).StatusCode);
        if (tipo != "servico-funil")
        {
            Assert.Equal(HttpStatusCode.NotFound, (await dona.PostAsync($"{rota}/{id}/clonar", null)).StatusCode);
        }

        // Clone: é dela, com outro id e o mesmo nome; o segundo ganha " (2)".
        var resposta = await dona.PostAsync($"/api/v1/modelos-globais/{tipo}/{id}/clonar", null);
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        var clone = await Ler(resposta);
        var cloneId = clone.GetProperty("id").GetGuid();
        Assert.NotEqual(id, cloneId);
        Assert.Equal(nome, clone.GetProperty(campoNome).GetString());
        Assert.Equal(nome, (await Ler(await dona.GetAsync($"{rota}/{cloneId}"))).GetProperty(campoNome).GetString());
        var segundo = await Ler(await dona.PostAsync($"/api/v1/modelos-globais/{tipo}/{id}/clonar", null));
        Assert.Equal($"{nome} (2)", segundo.GetProperty(campoNome).GetString());

        // A outra conta não vê o clone, e clona o mesmo global sem esbarrar no nome da primeira.
        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"{rota}/{cloneId}")).StatusCode);
        Assert.Equal(nome, (await Ler(await outra.PostAsync($"/api/v1/modelos-globais/{tipo}/{id}/clonar", null))).GetProperty(campoNome).GetString());

        // Editar e excluir o clone não muda o global; editar o global não muda o clone.
        var editado = await dona.PutAsync($"{rota}/{cloneId}", Json(corpo.Replace("{0}", "Meu " + nome)));
        Assert.True(editado.IsSuccessStatusCode, string.Join(" | ", _banco.Fabrica.Logs.Linhas.Where(linha => linha.Contains("Falha")).TakeLast(3)));
        Assert.Equal(nome, (await Ler(await dona.GetAsync($"/api/v1/modelos-globais/{tipo}/{id}"))).GetProperty(campoNome).GetString());
        Assert.Equal(HttpStatusCode.OK, (await NaVitrine(admin, vitrine, HttpMethod.Put, $"{rota}/{id}", Json(corpo.Replace("{0}", nome + " v2")))).StatusCode);
        Assert.Equal("Meu " + nome, (await Ler(await dona.GetAsync($"{rota}/{cloneId}"))).GetProperty(campoNome).GetString());
        Assert.Equal(nome + " v2", (await Ler(await dona.GetAsync($"/api/v1/modelos-globais/{tipo}/{id}"))).GetProperty(campoNome).GetString());

        // Despublicar: some para a assinante; o clone fica.
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/v1/admin/modelos-globais/{tipo}/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/modelos-globais/{tipo}/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"{rota}/{cloneId}")).StatusCode);

        // Excluir o modelo publicado na vitrine tira a linha do catálogo.
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/{tipo}/{id}", new { }));
        Assert.True((await NaVitrine(admin, vitrine, HttpMethod.Delete, $"{rota}/{id}")).IsSuccessStatusCode);
        Assert.DoesNotContain(await Publicados(dona, tipo), item => item.GetProperty("id").GetGuid() == id);
        await using var escopo = _banco.Fabrica.Services.CreateAsyncScope();
        var banco = escopo.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await banco.ModelosGlobais.AnyAsync(item => item.ModeloId == id));
    }

    [Fact]
    public async Task Clone_do_modelo_de_evento_usa_o_cadastro_da_conta_e_leva_os_vinculados_publicados()
    {
        var (admin, vitrine) = await EntrarAdmin();
        var dona = await Entrar();
        var sufixo = Guid.NewGuid().ToString("N")[..8];
        var servicoNovo = $"Drone {sufixo}";
        var servicoComum = $"Fotografia {sufixo}";

        // A dona já tem "Fotografia" no cadastro, com outra grafia: o clone casa com ele em vez de duplicar.
        var jaTem = (await Ler(await dona.PostAsJsonAsync("/api/v1/servicos-conta", new { nome = servicoComum.ToUpperInvariant() }))).GetProperty("id").GetGuid();

        var briefingId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-briefing",
            Json($$"""{"nome":"Briefing {{sufixo}}","secoes":[{"titulo":"Casal","perguntas":[{"enunciado":"Estilo?"}]}]}""")))).GetProperty("id").GetGuid();
        var mensagemId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-mensagens",
            Json($$"""{"nome":"Rascunho {{sufixo}}","texto":"Olá"}""")))).GetProperty("id").GetGuid();
        var modeloId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos",
            Json($$"""{"nome":"Casamento {{sufixo}}","tipo":"Casamento"}""")))).GetProperty("id").GetGuid();
        var original = await Ler(await NaVitrine(admin, vitrine, HttpMethod.Put, $"/api/v1/modelos/{modeloId}", JsonContent.Create(new
        {
            nome = $"Casamento {sufixo}",
            tipo = "Casamento",
            servicos = new[] { new { chave = "s1", nome = servicoNovo }, new { chave = "s2", nome = servicoComum } },
            etapas = new[] { new { chave = "e1", nome = "Reta final" } },
            tarefas = new object[]
            {
                new { servicoChave = "s1", titulo = "Contratar piloto", prazoRelativo = -60, checklist = new[] { new { texto = "Pedir autorização do local" } } },
                new { etapaChave = "e1", titulo = "Conferir lista" },
            },
            vinculos = new[] { new { tipo = "Briefing", bibliotecaId = briefingId }, new { tipo = "Mensagem", bibliotecaId = mensagemId } },
        })));
        Assert.Equal(2, original.GetProperty("vinculos").GetArrayLength());

        // Publica o modelo e o briefing; a mensagem fica como rascunho.
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/evento/{modeloId}", new { descricao = "Casamento completo" }));
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/briefing/{briefingId}", new { }));

        // A leitura do global não leva o serviço do cadastro da vitrine.
        var lido = await Ler(await dona.GetAsync($"/api/v1/modelos-globais/evento/{modeloId}"));
        Assert.All(lido.GetProperty("servicos").EnumerateArray(), item => Assert.Equal(JsonValueKind.Null, item.GetProperty("servicoContaId").ValueKind));

        var clone = await Ler(await dona.PostAsync($"/api/v1/modelos-globais/evento/{modeloId}/clonar", null));
        var servicos = clone.GetProperty("servicos").EnumerateArray().ToArray();
        Assert.Equal(2, servicos.Length);
        Assert.All(servicos, item => Assert.True(item.GetProperty("noCadastro").GetBoolean()));
        Assert.Equal(jaTem, servicos.Single(item => item.GetProperty("nome").GetString() == servicoComum.ToUpperInvariant()).GetProperty("servicoContaId").GetGuid());
        var cadastro = (await Ler(await dona.GetAsync("/api/v1/servicos-conta"))).EnumerateArray().ToArray();
        Assert.Single(cadastro, item => item.GetProperty("nome").GetString() == servicoNovo);
        Assert.Single(cadastro, item => string.Equals(item.GetProperty("nome").GetString(), servicoComum, StringComparison.OrdinalIgnoreCase));

        Assert.Equal(1, clone.GetProperty("etapas").GetArrayLength());
        var tarefas = clone.GetProperty("tarefas").EnumerateArray().ToArray();
        Assert.Equal(2, tarefas.Length);
        Assert.Equal(1, tarefas.Single(item => item.GetProperty("titulo").GetString() == "Contratar piloto").GetProperty("checklist").GetArrayLength());

        // O vínculo publicado aponta para um briefing novo, da dona; o vínculo com rascunho não veio.
        var vinculo = clone.GetProperty("vinculos").EnumerateArray().Single();
        Assert.Equal("Briefing", vinculo.GetProperty("tipo").GetString());
        var briefingDaDona = vinculo.GetProperty("bibliotecaId").GetGuid();
        Assert.NotEqual(briefingId, briefingDaDona);
        Assert.Equal($"Briefing {sufixo}", (await Ler(await dona.GetAsync($"/api/v1/modelos-briefing/{briefingDaDona}"))).GetProperty("nome").GetString());
        Assert.DoesNotContain((await Ler(await dona.GetAsync("/api/v1/modelos-mensagens"))).EnumerateArray(), item => item.GetProperty("nome").GetString() == $"Rascunho {sufixo}");

        // Nenhum id do clone existe na vitrine: nem do modelo, nem dos filhos.
        var idsDoClone = Ids(clone).ToHashSet();
        var idsDoOriginal = Ids(await Ler(await NaVitrine(admin, vitrine, HttpMethod.Get, $"/api/v1/modelos/{modeloId}"))).ToHashSet();
        Assert.NotEmpty(idsDoClone);
        Assert.Empty(idsDoClone.Intersect(idsDoOriginal));

        // O clone abre e grava pelas rotas comuns, como um modelo feito à mão.
        var cloneId = clone.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/modelos/{cloneId}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dona.PostAsync($"/api/v1/modelos/{cloneId}/clonar", null)).StatusCode);
    }

    [Fact]
    public async Task Clone_copia_os_arquivos_para_a_conta_e_a_assinante_so_le_arquivo_de_modelo_publicado()
    {
        var (admin, vitrine) = await EntrarAdmin();
        var dona = await Entrar();
        var sufixo = Guid.NewGuid().ToString("N")[..8];

        // Inspiração com foto.
        var foto = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-inspiracoes/arquivos", Imagem()))).GetProperty("arquivoId").GetGuid();
        var inspiracaoId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-inspiracoes",
            JsonContent.Create(new { nome = $"Rústico {sufixo}", itens = new object[] { new { arquivoId = foto }, new { url = "https://exemplo.com/ref" } } })))).GetProperty("id").GetGuid();

        // Contrato com logo.
        var contratoId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/contratos",
            JsonContent.Create(new { nome = $"Contrato {sufixo}", texto = "Contrato de {{contratante_nome}}" })))).GetProperty("id").GetGuid();
        var logo = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, $"/api/v1/contratos/{contratoId}/logo", Imagem()))).GetProperty("arquivoId").GetGuid();

        // Orçamento com foto na página de aceite.
        var midia = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-orcamento-funil/midias", Imagem()))).GetProperty("arquivoId").GetGuid();
        var orcamentoId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-orcamento-funil", JsonContent.Create(new
        {
            nome = $"Proposta {sufixo}",
            texto = "<p>Proposta para {{nome_oportunidade}}</p>",
            midias = new[] { new { espaco = "logo", arquivoId = midia, ordem = 0 } },
            depoimentos = new[] { new { texto = "Foi lindo!", autor = "Bia" } },
        })))).GetProperty("id").GetGuid();

        // Rascunho: o arquivo não abre pela rota de modelos globais, nem pela rota comum (é de outra conta).
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/modelos-globais/inspiracao/{inspiracaoId}/arquivos/{foto}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/arquivos/{foto}")).StatusCode);

        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/inspiracao/{inspiracaoId}", new { }));
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/contrato/{contratoId}", new { }));
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/orcamento-funil/{orcamentoId}", new { }));

        // Publicado: abre só o arquivo que é daquele modelo.
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/modelos-globais/inspiracao/{inspiracaoId}/arquivos/{foto}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/modelos-globais/inspiracao/{inspiracaoId}/arquivos/{logo}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/modelos-globais/contrato/{contratoId}/arquivos/{logo}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/modelos-globais/orcamento-funil/{orcamentoId}/arquivos/{midia}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/arquivos/{foto}")).StatusCode);

        // Inspiração: a foto do clone é um arquivo novo, da dona; o link continua.
        var inspiracao = await Ler(await dona.PostAsync($"/api/v1/modelos-globais/inspiracao/{inspiracaoId}/clonar", null));
        var itens = inspiracao.GetProperty("itens").EnumerateArray().ToArray();
        Assert.Equal(2, itens.Length);
        var fotoDaDona = itens[0].GetProperty("arquivoId").GetGuid();
        Assert.NotEqual(foto, fotoDaDona);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/arquivos/{fotoDaDona}")).StatusCode);
        Assert.Equal("https://exemplo.com/ref", itens[1].GetProperty("url").GetString());

        // Contrato: a logo é copiada.
        var contrato = await Ler(await dona.PostAsync($"/api/v1/modelos-globais/contrato/{contratoId}/clonar", null));
        var logoDaDona = contrato.GetProperty("logoArquivoId").GetGuid();
        Assert.NotEqual(logo, logoDaDona);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/arquivos/{logoDaDona}")).StatusCode);
        Assert.Equal($"Contrato {sufixo}", (await Ler(await dona.GetAsync($"/api/v1/contratos/{contrato.GetProperty("id").GetGuid()}"))).GetProperty("nome").GetString());

        // Orçamento: a foto da página de aceite é copiada e o depoimento vem junto.
        var orcamento = await Ler(await dona.PostAsync($"/api/v1/modelos-globais/orcamento-funil/{orcamentoId}/clonar", null));
        var midiaDaDona = orcamento.GetProperty("midias").EnumerateArray().Single().GetProperty("arquivoId").GetGuid();
        Assert.NotEqual(midia, midiaDaDona);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/arquivos/{midiaDaDona}")).StatusCode);
        Assert.Equal("Foi lindo!", orcamento.GetProperty("depoimentos").EnumerateArray().Single().GetProperty("texto").GetString());

        // Apagar o original na vitrine não afeta o arquivo do clone.
        Assert.True((await NaVitrine(admin, vitrine, HttpMethod.Delete, $"/api/v1/modelos-inspiracoes/{inspiracaoId}")).IsSuccessStatusCode);
        Assert.Equal(HttpStatusCode.OK, (await dona.GetAsync($"/api/v1/arquivos/{fotoDaDona}")).StatusCode);
    }

    [Fact]
    public async Task Assistente_ve_e_clona_so_os_tipos_do_modulo_liberado_e_contrato_e_so_do_dono()
    {
        var (admin, vitrine) = await EntrarAdmin();
        var dona = await Entrar();
        var sufixo = Guid.NewGuid().ToString("N")[..8];
        var briefingId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-briefing",
            Json($$"""{"nome":"Briefing {{sufixo}}","secoes":[]}""")))).GetProperty("id").GetGuid();
        var contratoId = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/contratos",
            JsonContent.Create(new { nome = $"Contrato {sufixo}", texto = "Texto" })))).GetProperty("id").GetGuid();
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/briefing/{briefingId}", new { }));
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/contrato/{contratoId}", new { }));

        var semModelos = await Convidar(dona, ["Eventos"]);
        Assert.Equal(HttpStatusCode.Forbidden, (await semModelos.GetAsync($"/api/v1/modelos-globais/briefing/{briefingId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await semModelos.PostAsync($"/api/v1/modelos-globais/briefing/{briefingId}/clonar", null)).StatusCode);
        Assert.Empty((await Ler(await semModelos.GetAsync("/api/v1/modelos-globais"))).EnumerateArray());

        var comModelos = await Convidar(dona, ["Modelos"]);
        Assert.Equal(HttpStatusCode.OK, (await comModelos.GetAsync($"/api/v1/modelos-globais/briefing/{briefingId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await comModelos.PostAsync($"/api/v1/modelos-globais/briefing/{briefingId}/clonar", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await comModelos.GetAsync($"/api/v1/modelos-globais/contrato/{contratoId}")).StatusCode);
        Assert.DoesNotContain(await Publicados(comModelos, null), item => item.GetProperty("tipo").GetString() == "contrato");
        Assert.Contains(await Publicados(dona, null), item => item.GetProperty("id").GetGuid() == contratoId);

        Assert.Equal(HttpStatusCode.NotFound, (await dona.GetAsync($"/api/v1/modelos-globais/inexistente/{briefingId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _banco.Fabrica.CreateClient().GetAsync("/api/v1/modelos-globais")).StatusCode);
    }

    [Fact]
    public async Task Conta_vitrine_e_unica_nao_tem_login_nem_assinatura_e_nao_aparece_como_conta()
    {
        var (admin, vitrine) = await EntrarAdmin();

        // Rodar a criação de novo não cria outra.
        await using (var escopo = _banco.Fabrica.Services.CreateAsyncScope())
        {
            await escopo.ServiceProvider.GetRequiredService<BootstrapContaVitrine>().ExecutarAsync();
            var banco = escopo.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(vitrine, (await banco.Contas.SingleAsync(conta => conta.Vitrine)).Id);
            Assert.False(await banco.Assinaturas.IgnoreQueryFilters().AnyAsync(item => item.ContaId == vitrine));

            // O controle diário passa por ela sem erro: a rodada percorre assinaturas, e a vitrine não tem.
            var rodada = await escopo.ServiceProvider.GetRequiredService<Project.Infrastructure.Assinaturas.AvisosAssinaturaServico>()
                .RodarAsync(DateTimeOffset.UtcNow, CancellationToken.None);
            Assert.True(rodada.Contas >= 0);
        }

        var lista = (await Ler(await admin.GetAsync("/api/v1/admin/usuarios"))).EnumerateArray().ToArray();
        Assert.DoesNotContain(lista, item => item.GetProperty("id").GetString() == vitrine.ToString());
        Assert.DoesNotContain(lista, item => item.GetProperty("email").GetString() == BootstrapContaVitrine.EmailDeServico);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/v1/admin/contas/{vitrine}/assinatura")).StatusCode);

        var entrada = await _banco.Fabrica.CreateClient().PostAsJsonAsync("/api/v1/conta/entrar", new { email = BootstrapContaVitrine.EmailDeServico, senha = Senha });
        Assert.False(entrada.IsSuccessStatusCode);

        // Operando como a vitrine, o Admin não clona para dentro dela.
        var id = (await Ler(await NaVitrine(admin, vitrine, HttpMethod.Post, "/api/v1/modelos-mensagens", Json($$"""{"nome":"M {{Guid.NewGuid():N}}","texto":"Olá"}""")))).GetProperty("id").GetGuid();
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/mensagem/{id}", new { }));
        Assert.Equal(HttpStatusCode.NotFound, (await NaVitrine(admin, vitrine, HttpMethod.Post, $"/api/v1/modelos-globais/mensagem/{id}/clonar")).StatusCode);

        // Publicar exige um modelo da vitrine: o de uma conta comum é recusado.
        var dona = await Entrar();
        var daDona = (await Ler(await dona.PostAsync("/api/v1/modelos-mensagens", Json("""{"nome":"Da dona","texto":"Oi"}""")))).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/mensagem/{daDona}", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/v1/admin/modelos-globais/mensagem/{id}", new { descricao = new string('x', 301) })).StatusCode);
    }

    private static IEnumerable<Guid> Ids(JsonElement elemento)
    {
        switch (elemento.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var propriedade in elemento.EnumerateObject())
                {
                    if (propriedade.NameEquals("id") && propriedade.Value.TryGetGuid(out var id))
                    {
                        yield return id;
                    }

                    foreach (var filho in Ids(propriedade.Value))
                    {
                        yield return filho;
                    }
                }

                break;
            case JsonValueKind.Array:
                foreach (var filho in elemento.EnumerateArray().SelectMany(Ids))
                {
                    yield return filho;
                }

                break;
        }
    }

    private static async Task<JsonElement[]> Publicados(HttpClient cliente, string? tipo) =>
        (await Ler(await cliente.GetAsync("/api/v1/modelos-globais" + (tipo is null ? "" : $"?tipo={tipo}")))).EnumerateArray().ToArray();

    private static StringContent Json(string corpo) => new(corpo, System.Text.Encoding.UTF8, "application/json");

    private static MultipartFormDataContent Imagem()
    {
        var arquivo = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xD9]);
        arquivo.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        return new MultipartFormDataContent { { arquivo, "arquivo", "foto.jpg" } };
    }

    /// <summary>O Admin operando como a conta vitrine: o mesmo pedido de uma conta comum, com o cabeçalho da conta.</summary>
    private static Task<HttpResponseMessage> NaVitrine(HttpClient admin, Guid vitrine, HttpMethod metodo, string caminho, HttpContent? corpo = null)
    {
        var pedido = new HttpRequestMessage(metodo, caminho) { Content = corpo };
        pedido.Headers.Add(AdminEndpoints.CabecalhoConta, vitrine.ToString());
        return admin.SendAsync(pedido);
    }

    private async Task<(HttpClient Admin, Guid Vitrine)> EntrarAdmin()
    {
        var email = $"adm-{Guid.NewGuid():N}@aralu.test";
        const string senha = "administrador-de-teste";
        var fabrica = new FabricaApi(_banco.Conexao, bootstrap: true, adminEmail: email, adminSenha: senha);
        await using (var escopo = fabrica.Services.CreateAsyncScope())
        {
            await escopo.ServiceProvider.GetRequiredService<BootstrapAdministrador>().ExecutarAsync();
        }

        var cliente = _banco.Fabrica.CreateClient();
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        var tela = await Ler(await cliente.GetAsync("/api/v1/admin/modelos-globais"));
        return (cliente, tela.GetProperty("contaVitrineId").GetGuid());
    }

    private async Task<HttpClient> Entrar()
    {
        var email = $"glob-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "confirmacao");
        var query = QueryHelpers.ParseQuery(new Uri(mensagem.Corpo).Query);
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new { usuarioId = query["usuarioId"].ToString(), token = query["token"].ToString() })).StatusCode);
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        return cliente;
    }

    /// <summary>Assistente da conta num grupo que vê todos os eventos e tem só os módulos indicados.</summary>
    private async Task<HttpClient> Convidar(HttpClient dono, string[] modulos)
    {
        var email = $"ass-{Guid.NewGuid():N}@aralu.test";
        var grupo = await Ler(await dono.PostAsJsonAsync("/api/v1/grupos-acesso", new
        {
            nome = $"Grupo {Guid.NewGuid():N}"[..20],
            veTodosEventos = true,
            permissoes = modulos.Select(modulo => new { modulo, ver = true, editar = true, excluir = true }).ToArray(),
        }));
        await Ler(await dono.PostAsJsonAsync("/api/v1/equipe", new { nome = "Ana Assistente", email, tipo = "Membro", grupoId = grupo.GetProperty("id").GetGuid() }));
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
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        return cliente;
    }

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.True(resposta.IsSuccessStatusCode, $"{(int)resposta.StatusCode}: {texto}");
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }
}
