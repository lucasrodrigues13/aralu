using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Negocio;

/// <summary>SPEC-083: etapas no modelo e no evento, no mesmo nível dos serviços.</summary>
[Collection(ColecaoApi.Nome)]
public class EtapasFluxoTests
{
    private const string Senha = "ceu-de-junho-42";
    private readonly BancoFixture _banco;

    public EtapasFluxoTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Modelo_com_etapas_grava_aplica_sem_duplicar_duplica_e_volta_do_evento()
    {
        var dono = await Entrar();
        var outra = await Entrar();
        var modeloId = await CriarModelo(dono, "Com etapas");

        var salvo = await Ler(await SalvarModelo(dono, modeloId, ModeloMusicaERetaFinal()));
        Assert.Equal(1, salvo.GetProperty("servicos").GetArrayLength());
        Assert.Equal(2, salvo.GetProperty("etapas").GetArrayLength());
        var retaFinal = salvo.GetProperty("etapas")[0];
        Assert.Equal("Reta final", retaFinal.GetProperty("nome").GetString());
        Assert.Equal("Pós-evento", salvo.GetProperty("etapas")[1].GetProperty("nome").GetString());
        var tarefas = salvo.GetProperty("tarefas").EnumerateArray().ToArray();
        Assert.Equal(8, tarefas.Length);
        Assert.Equal(4, tarefas.Count(t => t.GetProperty("servicoModeloId").ValueKind != JsonValueKind.Null));
        var daEtapa = tarefas.Where(t => t.GetProperty("etapaModeloId").ValueKind != JsonValueKind.Null).ToArray();
        Assert.Equal(3, daEtapa.Length);
        Assert.All(daEtapa, t =>
        {
            Assert.Equal(retaFinal.GetProperty("id").GetGuid(), t.GetProperty("etapaModeloId").GetGuid());
            Assert.Equal(JsonValueKind.Null, t.GetProperty("servicoModeloId").ValueKind);
        });

        // Reabrir devolve o mesmo conteúdo.
        var relido = await Ler(await dono.GetAsync($"/api/v1/modelos/{modeloId}"));
        Assert.Equal(2, relido.GetProperty("etapas").GetArrayLength());
        Assert.Equal(3, relido.GetProperty("tarefas").EnumerateArray().Count(t => t.GetProperty("etapaModeloId").ValueKind != JsonValueKind.Null));

        // Duplicar o modelo leva as etapas e as tarefas ligadas a elas.
        var copia = await Ler(await dono.PostAsync($"/api/v1/modelos/{modeloId}/clonar", null));
        Assert.Equal(2, copia.GetProperty("etapas").GetArrayLength());
        var etapaDaCopia = copia.GetProperty("etapas").EnumerateArray().Single(e => e.GetProperty("nome").GetString() == "Reta final");
        Assert.NotEqual(retaFinal.GetProperty("id").GetGuid(), etapaDaCopia.GetProperty("id").GetGuid());
        Assert.Equal(3, copia.GetProperty("tarefas").EnumerateArray().Count(t =>
            t.GetProperty("etapaModeloId").ValueKind != JsonValueKind.Null
            && t.GetProperty("etapaModeloId").GetGuid() == etapaDaCopia.GetProperty("id").GetGuid()));

        // Aplicar ao evento: cria as etapas e liga as tarefas; a prévia conta as etapas novas.
        var eventoId = await CriarEvento(dono);
        var previa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aplicar-modelo/previa", new { modeloId }));
        Assert.Equal(8, previa.GetProperty("tarefasNovas").GetInt32());
        Assert.Equal(1, previa.GetProperty("servicosNovos").GetInt32());
        Assert.Equal(2, previa.GetProperty("etapasNovas").GetInt32());
        Assert.Contains("2 etapas", previa.GetProperty("resumo").GetString());
        Assert.Equal(0, (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/etapas"))).GetArrayLength());

        await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aplicar-modelo", new { modeloId }));
        var etapas = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/etapas"));
        Assert.Equal(new[] { "Reta final", "Pós-evento" }, etapas.EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToArray());
        var etapaId = etapas[0].GetProperty("id").GetGuid();
        var doEvento = (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).EnumerateArray().ToArray();
        Assert.Equal(8, doEvento.Length);
        var naEtapa = doEvento.Where(t => t.GetProperty("etapa").GetString() == "Reta final").ToArray();
        Assert.Equal(3, naEtapa.Length);
        Assert.All(naEtapa, t =>
        {
            Assert.Equal(etapaId, t.GetProperty("etapaEventoId").GetGuid());
            Assert.Equal(JsonValueKind.Null, t.GetProperty("servicoEventoId").ValueKind);
        });
        Assert.Equal(4, doEvento.Count(t => t.GetProperty("servico").GetString() == "Música"));

        // Aplicar de novo não duplica etapa nem tarefa.
        var segunda = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aplicar-modelo/previa", new { modeloId }));
        Assert.Equal(0, segunda.GetProperty("tarefasNovas").GetInt32());
        Assert.Equal(0, segunda.GetProperty("etapasNovas").GetInt32());
        Assert.Equal(2, segunda.GetProperty("etapasExistentes").GetInt32());
        await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/aplicar-modelo", new { modeloId }));
        Assert.Equal(2, (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/etapas"))).GetArrayLength());
        Assert.Equal(8, (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).GetArrayLength());

        // Etapa com o mesmo nome (sem diferenciar maiúsculas) já existente no evento é reaproveitada.
        var outroEvento = await CriarEvento(dono);
        var jaExistia = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{outroEvento}/etapas", new { nome = "RETA FINAL" }));
        var previaOutro = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{outroEvento}/aplicar-modelo/previa", new { modeloId }));
        Assert.Equal(1, previaOutro.GetProperty("etapasNovas").GetInt32());
        Assert.Equal(1, previaOutro.GetProperty("etapasExistentes").GetInt32());
        await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{outroEvento}/aplicar-modelo", new { modeloId }));
        Assert.Equal(2, (await Ler(await dono.GetAsync($"/api/v1/eventos/{outroEvento}/etapas"))).GetArrayLength());
        Assert.Equal(3, (await Ler(await dono.GetAsync($"/api/v1/eventos/{outroEvento}/tarefas"))).EnumerateArray()
            .Count(t => t.GetProperty("etapaEventoId").ValueKind != JsonValueKind.Null && t.GetProperty("etapaEventoId").GetGuid() == jaExistia.GetProperty("id").GetGuid()));

        // Salvar o evento como modelo preserva as etapas (inclusive a vazia) e a ligação das tarefas.
        var previaSalvar = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/salvar-como-modelo/previa", new { nome = (string?)null }));
        Assert.Equal(2, previaSalvar.GetProperty("etapas").GetInt32());
        var doEventoParaModelo = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/salvar-como-modelo", new { nome = "Do evento" }));
        Assert.Equal(new[] { "Reta final", "Pós-evento" }, doEventoParaModelo.GetProperty("etapas").EnumerateArray().Select(e => e.GetProperty("nome").GetString()).ToArray());
        var etapaVolta = doEventoParaModelo.GetProperty("etapas")[0].GetProperty("id").GetGuid();
        Assert.Equal(3, doEventoParaModelo.GetProperty("tarefas").EnumerateArray()
            .Count(t => t.GetProperty("etapaModeloId").ValueKind != JsonValueKind.Null && t.GetProperty("etapaModeloId").GetGuid() == etapaVolta));
        Assert.Equal(4, doEventoParaModelo.GetProperty("tarefas").EnumerateArray().Count(t => t.GetProperty("servicoModeloId").ValueKind != JsonValueKind.Null));

        // Outra conta não enxerga nem mexe nas etapas do evento.
        Assert.Equal(HttpStatusCode.NotFound, (await outra.GetAsync($"/api/v1/eventos/{eventoId}/etapas")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas", new { nome = "X" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.PutAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}", new { nome = "X" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outra.DeleteAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}")).StatusCode);
    }

    [Fact]
    public async Task Modelo_recusa_etapa_sem_nome_nome_repetido_e_tarefa_com_servico_e_etapa()
    {
        var dono = await Entrar();
        var modeloId = await CriarModelo(dono, "Validação");

        Assert.Equal(HttpStatusCode.BadRequest, (await SalvarModelo(dono, modeloId, new
        {
            nome = "Validação",
            tipo = "Casamento",
            etapas = new[] { new { chave = "e1", nome = "  " } },
        })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await SalvarModelo(dono, modeloId, new
        {
            nome = "Validação",
            tipo = "Casamento",
            etapas = new[] { new { chave = "e1", nome = "Reta final" }, new { chave = "e2", nome = "reta FINAL" } },
        })).StatusCode);

        var recusada = await SalvarModelo(dono, modeloId, new
        {
            nome = "Validação",
            tipo = "Casamento",
            servicos = new[] { new { chave = "s1", nome = "Música" } },
            etapas = new[] { new { chave = "e1", nome = "Reta final" } },
            tarefas = new[] { new { servicoChave = "s1", etapaChave = "e1", titulo = "Nos dois" } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, recusada.StatusCode);
        Assert.Contains("serviço ou em uma etapa", await recusada.Content.ReadAsStringAsync());

        // Nada foi gravado nas tentativas recusadas.
        var relido = await Ler(await dono.GetAsync($"/api/v1/modelos/{modeloId}"));
        Assert.Equal(0, relido.GetProperty("etapas").GetArrayLength());
        Assert.Equal(0, relido.GetProperty("tarefas").GetArrayLength());

        // Remover a etapa no editor (ela some do pedido): as tarefas dela ficam sem grupo e nenhuma é apagada.
        await Ler(await SalvarModelo(dono, modeloId, ModeloMusicaERetaFinal()));
        var semEtapa = await Ler(await SalvarModelo(dono, modeloId, ModeloMusicaERetaFinal(comEtapas: false)));
        Assert.Equal(0, semEtapa.GetProperty("etapas").GetArrayLength());
        Assert.Equal(8, semEtapa.GetProperty("tarefas").GetArrayLength());
        Assert.Equal(4, semEtapa.GetProperty("tarefas").EnumerateArray().Count(t =>
            t.GetProperty("servicoModeloId").ValueKind == JsonValueKind.Null && t.GetProperty("etapaModeloId").ValueKind == JsonValueKind.Null));
    }

    [Fact]
    public async Task Evento_cria_renomeia_e_remove_etapa_sem_apagar_tarefa()
    {
        var dono = await Entrar();
        var eventoId = await CriarEvento(dono);

        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas", new { nome = " " })).StatusCode);
        var etapa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas", new { nome = "Reta final" }));
        var etapaId = etapa.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas", new { nome = "reta final" })).StatusCode);
        var outraEtapa = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas", new { nome = "Pós-evento" }));

        var evento = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/servicos", new { nome = "Música" }));
        var servicoId = evento.GetProperty("servicos").EnumerateArray().Single(s => s.GetProperty("nome").GetString() == "Música").GetProperty("id").GetGuid();

        // Serviço e etapa ao mesmo tempo: recusado, na criação e na edição.
        var nosDois = await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new
        {
            titulo = "Nos dois",
            servicoEventoId = servicoId,
            etapaEventoId = etapaId,
            atualizarServico = true,
        });
        Assert.Equal(HttpStatusCode.BadRequest, nosDois.StatusCode);
        Assert.Contains("serviço ou em uma etapa", await nosDois.Content.ReadAsStringAsync());

        // Etapa de outro evento: recusado.
        var outroEvento = await CriarEvento(dono);
        var etapaDeFora = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{outroEvento}/etapas", new { nome = "De fora" }));
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new
        {
            titulo = "Etapa errada",
            etapaEventoId = etapaDeFora.GetProperty("id").GetGuid(),
            atualizarServico = true,
        })).StatusCode);

        var lista = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Checar lista de presença", etapaEventoId = etapaId, atualizarServico = true }));
        Assert.Equal("Reta final", lista.GetProperty("etapa").GetString());
        Assert.Equal(JsonValueKind.Null, lista.GetProperty("servico").ValueKind);
        var otimistas = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Deixá-los otimistas", etapaEventoId = etapaId, atualizarServico = true }));
        var banda = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Contratar banda", servicoEventoId = servicoId, atualizarServico = true }));
        // Tarefa antiga, sem grupo, continua lendo e gravando igual.
        var solta = await Ler(await dono.PostAsJsonAsync($"/api/v1/eventos/{eventoId}/tarefas", new { titulo = "Sem grupo" }));
        Assert.Equal(JsonValueKind.Null, solta.GetProperty("etapaEventoId").ValueKind);
        Assert.Equal(JsonValueKind.Null, solta.GetProperty("servicoEventoId").ValueKind);

        var tarefaId = lista.GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new
        {
            titulo = "Checar lista de presença",
            situacao = "Pendente",
            servicoEventoId = servicoId,
            etapaEventoId = etapaId,
            atualizarServico = true,
        })).StatusCode);

        // Editar sem mexer no grupo mantém a etapa; trocar para serviço tira a etapa; e o caminho de volta.
        var semMexer = await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new { titulo = "Checar a lista de presença", situacao = "Pendente" }));
        Assert.Equal(etapaId, semMexer.GetProperty("etapaEventoId").GetGuid());
        var noServico = await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new { titulo = "Checar a lista de presença", situacao = "Pendente", servicoEventoId = servicoId, atualizarServico = true }));
        Assert.Equal(JsonValueKind.Null, noServico.GetProperty("etapaEventoId").ValueKind);
        Assert.Equal("Música", noServico.GetProperty("servico").GetString());
        var deVolta = await Ler(await dono.PutAsJsonAsync($"/api/v1/tarefas/{tarefaId}", new { titulo = "Checar a lista de presença", situacao = "Pendente", etapaEventoId = etapaId, atualizarServico = true }));
        Assert.Equal(etapaId, deVolta.GetProperty("etapaEventoId").GetGuid());
        Assert.Equal(JsonValueKind.Null, deVolta.GetProperty("servicoEventoId").ValueKind);

        // Renomear: o nome novo aparece nas tarefas; nome de outra etapa é recusado.
        Assert.Equal(HttpStatusCode.BadRequest, (await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}", new { nome = "PÓS-EVENTO" })).StatusCode);
        var renomeada = await Ler(await dono.PutAsJsonAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}", new { nome = "Semana do evento" }));
        Assert.Equal("Semana do evento", renomeada.GetProperty("nome").GetString());
        var depoisDeRenomear = (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).EnumerateArray().ToArray();
        Assert.Equal(2, depoisDeRenomear.Count(t => t.GetProperty("etapa").GetString() == "Semana do evento"));

        // Relatório de tarefas mostra a etapa da tarefa.
        var relatorio = await Ler(await dono.GetAsync($"/api/v1/relatorios/tarefas?eventoId={eventoId}&publico=interno"));
        var noRelatorio = relatorio.GetProperty("todas").EnumerateArray().Single(t => t.GetProperty("id").GetGuid() == tarefaId);
        Assert.Equal("Semana do evento", noRelatorio.GetProperty("etapa").GetString());
        Assert.Equal(JsonValueKind.Null, noRelatorio.GetProperty("servico").ValueKind);

        // Remover a etapa: as tarefas ficam sem grupo e nenhuma é apagada.
        Assert.Equal(HttpStatusCode.OK, (await dono.DeleteAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}")).StatusCode);
        var restantes = await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/etapas"));
        Assert.Equal(outraEtapa.GetProperty("id").GetGuid(), restantes.EnumerateArray().Single().GetProperty("id").GetGuid());
        var depois = (await Ler(await dono.GetAsync($"/api/v1/eventos/{eventoId}/tarefas"))).EnumerateArray().ToArray();
        Assert.Equal(4, depois.Length);
        foreach (var id in new[] { tarefaId, otimistas.GetProperty("id").GetGuid() })
        {
            var tarefa = depois.Single(t => t.GetProperty("id").GetGuid() == id);
            Assert.Equal(JsonValueKind.Null, tarefa.GetProperty("etapaEventoId").ValueKind);
            Assert.Equal(JsonValueKind.Null, tarefa.GetProperty("etapa").ValueKind);
            Assert.Equal(JsonValueKind.Null, tarefa.GetProperty("servicoEventoId").ValueKind);
        }

        Assert.Equal("Música", depois.Single(t => t.GetProperty("id").GetGuid() == banda.GetProperty("id").GetGuid()).GetProperty("servico").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await dono.DeleteAsync($"/api/v1/eventos/{eventoId}/etapas/{etapaId}")).StatusCode);
    }

    /// <summary>Serviço "Música" com quatro tarefas, etapa "Reta final" com três, etapa vazia e uma tarefa sem grupo.</summary>
    private static object ModeloMusicaERetaFinal(bool comEtapas = true) => new
    {
        nome = "Com etapas",
        tipo = "Casamento",
        servicos = new[] { new { chave = "s1", nome = "Música" } },
        etapas = comEtapas
            ? new[] { new { chave = "e1", nome = "Reta final" }, new { chave = "e2", nome = "Pós-evento" } }
            : [],
        tarefas = new object[]
        {
            new { servicoChave = "s1", titulo = "Contratar banda da cerimônia", prazoRelativo = -120 },
            new { servicoChave = "s1", titulo = "Contratar banda da festa", prazoRelativo = -120 },
            new { servicoChave = "s1", titulo = "Contratar DJ", prazoRelativo = -90 },
            new { servicoChave = "s1", titulo = "Contratar caixas de som", prazoRelativo = -60 },
            new { etapaChave = "e1", titulo = "Checar lista de presença", prazoRelativo = -7 },
            new { etapaChave = "e1", titulo = "Fazer atividade de intimidade com o casal", prazoRelativo = -5 },
            new { etapaChave = "e1", titulo = "Deixá-los otimistas", prazoRelativo = -2 },
            new { titulo = "Enviar save the date" },
        },
    };

    private static async Task<Guid> CriarModelo(HttpClient cliente, string nome) =>
        (await Ler(await cliente.PostAsJsonAsync("/api/v1/modelos", new { nome, tipo = "Casamento" }))).GetProperty("id").GetGuid();

    private static Task<HttpResponseMessage> SalvarModelo(HttpClient cliente, Guid modeloId, object pedido) =>
        cliente.PutAsJsonAsync($"/api/v1/modelos/{modeloId}", pedido);

    private static async Task<Guid> CriarEvento(HttpClient cliente) =>
        (await Ler(await cliente.PostAsJsonAsync("/api/v1/eventos", new
        {
            tipo = "Casamento",
            primeiroNome = "Ana",
            segundoNome = "Bruno",
            data = "2027-06-20",
        }))).GetProperty("id").GetGuid();

    private async Task<HttpClient> Entrar()
    {
        var email = $"etapas-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.Created, (await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true })).StatusCode);
        var mensagem = _banco.Fabrica.Email.Mensagens.Last(item => item.Email == email && item.Tipo == "confirmacao");
        var query = QueryHelpers.ParseQuery(new Uri(mensagem.Corpo).Query);
        Assert.Equal(HttpStatusCode.OK, (await cliente.PostAsJsonAsync("/api/v1/conta/confirmar-email", new { usuarioId = query["usuarioId"].ToString(), token = query["token"].ToString() })).StatusCode);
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

    private sealed record Sessao(string Token);
}
