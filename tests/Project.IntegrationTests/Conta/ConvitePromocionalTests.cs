using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Project.Application.Conta;
using Project.Domain.Assinaturas;
using Project.Infrastructure.Conta;
using Project.Infrastructure.Persistencia;
using Project.IntegrationTests.Suporte;

namespace Project.IntegrationTests.Conta;

/// <summary>Link de cadastro com trial e desconto (parceiras fundadoras): Admin cria, o cadastro aplica, o limite segura.</summary>
[Collection(ColecaoApi.Nome)]
public class ConvitePromocionalTests
{
    private const string Senha = "ceu-de-junho-42";
    private readonly BancoFixture _banco;

    public ConvitePromocionalTests(BancoFixture banco) => _banco = banco;

    [Fact]
    public async Task Convite_de_plano_nao_publico_com_desconto_em_reais_nasce_no_plano_e_fica_no_historico()
    {
        var admin = await EntrarAdmin();
        var codigoPlano = $"parc-{Guid.NewGuid():N}"[..20];
        var plano = await Ler(await admin.PostAsJsonAsync("/api/v1/admin/planos", new { codigo = codigoPlano, nome = "Parceiras", valorMensal = 199m, publico = false, ativo = true }));
        var planoId = plano.GetProperty("id").GetGuid();
        var convite = await Ler(await admin.PostAsJsonAsync("/api/v1/admin/convites", new
        {
            nome = "Parceiras fundadoras",
            planoId,
            diasDeTrial = 30,
            descontoValor = 99m,
            mesesDeDesconto = 5,
            limiteDeUsos = 5,
        }));
        var codigo = convite.GetProperty("codigo").GetString()!;
        Assert.Equal(10, codigo.Length);
        Assert.Equal("Parceiras", convite.GetProperty("plano").GetString());
        Assert.Equal(100m, convite.GetProperty("valorComDesconto").GetDecimal());

        // A tela de cadastro mostra o plano e a condição antes de criar a conta.
        var anonimo = _banco.Fabrica.CreateClient();
        var publico = await Ler(await anonimo.GetAsync($"/api/v1/conta/convites/{codigo.ToUpperInvariant()}"));
        Assert.Equal("Parceiras fundadoras", publico.GetProperty("nome").GetString());
        Assert.Equal("Parceiras", publico.GetProperty("plano").GetString());
        Assert.Equal(199m, publico.GetProperty("valorDoPlano").GetDecimal());
        Assert.Equal(30, publico.GetProperty("diasDeTrial").GetInt32());
        Assert.Equal(100m, publico.GetProperty("valorComDesconto").GetDecimal());
        Assert.Equal(5, publico.GetProperty("mesesDeDesconto").GetInt32());
        Assert.False(publico.TryGetProperty("usos", out _));

        var antes = DateTimeOffset.UtcNow;
        var (email, contaId) = await Cadastrar(codigo);

        await using var banco = Banco();
        var assinatura = await banco.Assinaturas.IgnoreQueryFilters().AsNoTracking().SingleAsync(item => item.ContaId == contaId);
        Assert.Equal(SituacaoAssinatura.Trial, assinatura.Situacao);
        Assert.Equal(planoId, assinatura.PlanoId);
        Assert.InRange(assinatura.TrialTerminaEm, antes.AddDays(30), DateTimeOffset.UtcNow.AddDays(30));
        Assert.Equal(99m, assinatura.DescontoValor);
        Assert.Null(assinatura.DescontoPercentual);
        Assert.Equal(100m, assinatura.Valor);
        var primeira = assinatura.PrimeiroVencimento(DateTimeOffset.UtcNow, documentoJaUsado: false);
        Assert.Equal(primeira.AddMonths(4).AddDays(15), assinatura.DescontoAte);
        Assert.Equal(100m, assinatura.ValorPara(199m, primeira.AddMonths(4)));
        Assert.Equal(199m, assinatura.ValorPara(199m, primeira.AddMonths(5)));

        // O Admin vê no histórico da conta e na lista de convites.
        var conta = await Ler(await admin.GetAsync($"/api/v1/admin/contas/{contaId}/assinatura"));
        var historico = conta.GetProperty("historico").EnumerateArray().Single();
        Assert.Equal("Convite", historico.GetProperty("tipo").GetString());
        Assert.Contains("Parceiras fundadoras", historico.GetProperty("detalhe").GetString());
        Assert.Contains("R$ 99,00", historico.GetProperty("detalhe").GetString());
        Assert.Equal("Parceiras", conta.GetProperty("plano").GetString());
        Assert.Equal(100m, conta.GetProperty("valorCobrado").GetDecimal());
        Assert.Equal(99m, conta.GetProperty("descontoValor").GetDecimal());
        var lista = (await Ler(await admin.GetAsync("/api/v1/admin/convites"))).EnumerateArray()
            .Single(item => item.GetProperty("codigo").GetString() == codigo);
        Assert.Equal(1, lista.GetProperty("usos").GetInt32());
        Assert.Equal(email, lista.GetProperty("contas").EnumerateArray().Single().GetProperty("email").GetString());

        // No plano não público, a dona só vê ele para assinar.
        var dona = await Entrar(email);
        var planos = (await Ler(await dona.GetAsync("/api/v1/assinatura/planos"))).EnumerateArray().Select(item => item.GetProperty("id").GetGuid()).ToArray();
        Assert.Equal([planoId], planos);

        // Plano desativado: o link para de aceitar cadastro.
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/planos/{planoId}", new { codigo = codigoPlano, nome = "Parceiras", valorMensal = 199m, publico = false, ativo = false }));
        Assert.Equal(HttpStatusCode.NotFound, (await anonimo.GetAsync($"/api/v1/conta/convites/{codigo}")).StatusCode);
    }

    [Fact]
    public async Task Convite_com_desconto_em_percentual_no_plano_padrao()
    {
        var admin = await EntrarAdmin();
        var convite = await Ler(await admin.PostAsJsonAsync("/api/v1/admin/convites", new { nome = "Feira", diasDeTrial = 21, descontoPercentual = 30m, mesesDeDesconto = 3 }));
        Assert.Equal(Plano.ProId, convite.GetProperty("planoId").GetGuid());
        Assert.Equal(125.30m, convite.GetProperty("valorComDesconto").GetDecimal());

        var (_, contaId) = await Cadastrar(convite.GetProperty("codigo").GetString());

        await using var banco = Banco();
        var assinatura = await banco.Assinaturas.IgnoreQueryFilters().AsNoTracking().SingleAsync(item => item.ContaId == contaId);
        Assert.Equal(Plano.ProId, assinatura.PlanoId);
        Assert.Equal(30m, assinatura.DescontoPercentual);
        Assert.Null(assinatura.DescontoValor);
        Assert.Equal(125.30m, assinatura.Valor);
    }

    [Fact]
    public async Task Link_esgotado_desligado_ou_inexistente_nao_cria_conta()
    {
        var admin = await EntrarAdmin();
        var codigo = $"teste-{Guid.NewGuid():N}"[..20];
        var convite = await Ler(await admin.PostAsJsonAsync("/api/v1/admin/convites", new { codigo, nome = "Só uma", diasDeTrial = 30, limiteDeUsos = 1 }));
        Assert.Equal(codigo, convite.GetProperty("codigo").GetString());

        await Cadastrar(codigo);

        // Esgotou: a tela recebe 404 e o cadastro, 409, sem criar o login.
        var anonimo = _banco.Fabrica.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await anonimo.GetAsync($"/api/v1/conta/convites/{codigo}")).StatusCode);
        var email = $"org-{Guid.NewGuid():N}@aralu.test";
        var esgotado = await anonimo.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true, convite = codigo });
        Assert.Equal(HttpStatusCode.Conflict, esgotado.StatusCode);
        Assert.Contains("convite-indisponivel", await esgotado.Content.ReadAsStringAsync());
        await using (var banco = Banco())
        {
            Assert.False(await banco.Users.AnyAsync(item => item.Email == email));
        }

        // Aumentar o limite reabre; desligar fecha de novo.
        var id = convite.GetProperty("id").GetGuid();
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/convites/{id}", new { nome = "Só uma", diasDeTrial = 30, limiteDeUsos = 2 }));
        Assert.Equal(HttpStatusCode.OK, (await anonimo.GetAsync($"/api/v1/conta/convites/{codigo}")).StatusCode);
        await Ler(await admin.PutAsJsonAsync($"/api/v1/admin/convites/{id}", new { nome = "Só uma", diasDeTrial = 30, limiteDeUsos = 2, ativo = false }));
        Assert.Equal(HttpStatusCode.NotFound, (await anonimo.GetAsync($"/api/v1/conta/convites/{codigo}")).StatusCode);

        var inexistente = await anonimo.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true, convite = "nao-existe-mesmo" });
        Assert.Equal(HttpStatusCode.Conflict, inexistente.StatusCode);
    }

    [Fact]
    public async Task Cadastros_ao_mesmo_tempo_nao_passam_do_limite()
    {
        var admin = await EntrarAdmin();
        var convite = await Ler(await admin.PostAsJsonAsync("/api/v1/admin/convites", new { nome = "Corrida", diasDeTrial = 30, limiteDeUsos = 2 }));
        var codigo = convite.GetProperty("codigo").GetString()!;

        var respostas = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ =>
            _banco.Fabrica.CreateClient().PostAsJsonAsync("/api/v1/conta/cadastro", new
            {
                email = $"org-{Guid.NewGuid():N}@aralu.test",
                senha = Senha,
                confirmacao = Senha,
                aceiteTermos = true,
                convite = codigo,
            })));

        Assert.Equal(2, respostas.Count(item => item.StatusCode == HttpStatusCode.Created));
        Assert.Equal(4, respostas.Count(item => item.StatusCode == HttpStatusCode.Conflict));
        await using var banco = Banco();
        var id = convite.GetProperty("id").GetGuid();
        Assert.Equal(2, (await banco.ConvitesPromocionais.AsNoTracking().SingleAsync(item => item.Id == id)).Usos);
        Assert.Equal(2, await banco.Assinaturas.IgnoreQueryFilters().CountAsync(item => item.ConvitePromocionalId == id));
    }

    [Fact]
    public async Task Admin_valida_o_convite()
    {
        var admin = await EntrarAdmin();
        async Task<HttpStatusCode> Criar(object pedido) => (await admin.PostAsJsonAsync("/api/v1/admin/convites", pedido)).StatusCode;

        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "", diasDeTrial = 30 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 0 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 91 }));
        // Desconto sem meses, meses sem desconto, % e R$ juntos, fora da faixa ou acima do valor do plano.
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, descontoValor = 79m }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, mesesDeDesconto = 5 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, descontoValor = 79m, mesesDeDesconto = 0 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, descontoValor = 79m, descontoPercentual = 10m, mesesDeDesconto = 5 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, descontoPercentual = 101m, mesesDeDesconto = 5 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, descontoValor = 180m, mesesDeDesconto = 5 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, planoId = Guid.NewGuid() }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, limiteDeUsos = 0 }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "X", diasDeTrial = 30, codigo = "com espaço" }));

        var codigo = $"dup-{Guid.NewGuid():N}"[..16];
        Assert.Equal(HttpStatusCode.Created, await Criar(new { nome = "X", diasDeTrial = 30, codigo }));
        Assert.Equal(HttpStatusCode.BadRequest, await Criar(new { nome = "Y", diasDeTrial = 30, codigo = codigo.ToUpperInvariant() }));

        // Só o Admin da plataforma mexe em convites.
        var dona = await Entrar((await Cadastrar(null)).Email);
        Assert.Equal(HttpStatusCode.Forbidden, (await dona.GetAsync("/api/v1/admin/convites")).StatusCode);
    }

    private async Task<(string Email, Guid ContaId)> Cadastrar(string? convite)
    {
        var email = $"org-{Guid.NewGuid():N}@aralu.test";
        var cliente = _banco.Fabrica.CreateClient();
        var resposta = await cliente.PostAsJsonAsync("/api/v1/conta/cadastro", new { email, senha = Senha, confirmacao = Senha, aceiteTermos = true, convite });
        Assert.Equal(HttpStatusCode.Created, resposta.StatusCode);
        await using var banco = Banco();
        var usuario = await banco.Users.SingleAsync(item => item.Email == email);
        usuario.EmailConfirmed = true;
        await banco.SaveChangesAsync();
        return (email, Guid.Parse(usuario.Id));
    }

    private async Task<HttpClient> Entrar(string email)
    {
        var cliente = _banco.Fabrica.CreateClient();
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email, senha = Senha }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        return cliente;
    }

    private async Task<HttpClient> EntrarAdmin()
    {
        var adminEmail = $"adm-{Guid.NewGuid():N}@aralu.test";
        const string senhaAdmin = "administrador-de-teste";
        var fabrica = new FabricaApi(_banco.Conexao, bootstrap: true, adminEmail: adminEmail, adminSenha: senhaAdmin);
        await using (var escopo = fabrica.Services.CreateAsyncScope())
        {
            await escopo.ServiceProvider.GetRequiredService<BootstrapAdministrador>().ExecutarAsync();
        }

        var cliente = _banco.Fabrica.CreateClient();
        var sessao = await Ler(await cliente.PostAsJsonAsync("/api/v1/conta/entrar", new { email = adminEmail, senha = senhaAdmin }));
        cliente.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", sessao.GetProperty("token").GetString());
        return cliente;
    }

    private AppDbContext Banco() => new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_banco.Conexao).Options);

    private static async Task<JsonElement> Ler(HttpResponseMessage resposta)
    {
        var texto = await resposta.Content.ReadAsStringAsync();
        Assert.True(resposta.IsSuccessStatusCode, texto);
        using var documento = JsonDocument.Parse(texto);
        return documento.RootElement.Clone();
    }
}
