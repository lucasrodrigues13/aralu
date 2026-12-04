using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Project.Application.Cep;
using Project.Infrastructure.Conta;

namespace Project.IntegrationTests.Suporte;

public sealed class FabricaApi : WebApplicationFactory<Program>
{
    static FabricaApi()
    {
        // O atraso de appsettings.json é só para ver Pendente e Processando na tela.
        Environment.SetEnvironmentVariable("Importacao__AtrasoSegundos", "0");
    }

    private readonly string _conexao;
    private readonly bool _bootstrap;
    private readonly string? _adminEmail;
    private readonly string? _adminSenha;
    private readonly int _cadastroPorHora;
    private readonly int _loginPorMinuto;
    private readonly int _recuperacaoPorHora;
    private readonly int _reenvioPorHora;
    private readonly int _loginPorEmail;
    private readonly string? _ipConexao;
    private readonly string? _redeConhecida;
    private readonly int _publicoPorMinuto;
    private readonly int _leadsPorContaPorHora;

    public FabricaApi(
        string conexao,
        EmailCapturado? email = null,
        bool bootstrap = false,
        string? adminEmail = null,
        string? adminSenha = null,
        int cadastroPorHora = 1000,
        int loginPorMinuto = 1000,
        int recuperacaoPorHora = 1000,
        int reenvioPorHora = 1000,
        int loginPorEmail = 1000,
        string? ipConexao = null,
        string? redeConhecida = null,
        int publicoPorMinuto = 100000,
        int leadsPorContaPorHora = 100000)
    {
        _conexao = conexao;
        Email = email ?? new EmailCapturado();
        Logs = new ColetorLog();
        _bootstrap = bootstrap;
        _adminEmail = adminEmail;
        _adminSenha = adminSenha;
        _cadastroPorHora = cadastroPorHora;
        _loginPorMinuto = loginPorMinuto;
        _recuperacaoPorHora = recuperacaoPorHora;
        _reenvioPorHora = reenvioPorHora;
        _loginPorEmail = loginPorEmail;
        _ipConexao = ipConexao;
        _redeConhecida = redeConhecida;
        _publicoPorMinuto = publicoPorMinuto;
        _leadsPorContaPorHora = leadsPorContaPorHora;
    }

    public EmailCapturado Email { get; }

    public AsaasDeTeste Asaas { get; } = new();

    public ColetorLog Logs { get; }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Default", _conexao);
        builder.UseSetting("Jwt:Secret", "segredo-de-teste-com-32-caracteres");
        builder.UseSetting("Jwt:Issuer", "aralu-test");
        builder.UseSetting("Jwt:Audience", "aralu-test");
        builder.UseSetting("Jwt:ExpiryHours", "8");
        builder.UseSetting("PublicUrl", "http://localhost:4200");
        builder.UseSetting("DataProtection:KeysPath", Path.Combine(Path.GetTempPath(), "aralu-chaves-teste"));
        builder.UseSetting("Email:Password", "smtp-segredo-nao-logar");
        builder.UseSetting("Bootstrap:Enabled", _bootstrap ? "true" : "false");
        builder.UseSetting("Bootstrap:AdminEmail", _adminEmail ?? "");
        builder.UseSetting("Bootstrap:AdminPassword", _adminSenha ?? "");
        builder.UseSetting("RateLimit:CadastroPorHora", _cadastroPorHora.ToString());
        builder.UseSetting("RateLimit:LoginPorMinuto", _loginPorMinuto.ToString());
        builder.UseSetting("RateLimit:RecuperacaoPorHora", _recuperacaoPorHora.ToString());
        builder.UseSetting("RateLimit:ReenvioPorHora", _reenvioPorHora.ToString());
        builder.UseSetting("RateLimit:LoginPorEmail", _loginPorEmail.ToString());
        if (_redeConhecida is not null)
        {
            builder.UseSetting("ForwardedHeaders:KnownNetworks:0", _redeConhecida);
        }

        builder.UseSetting("RateLimit:PublicoPorMinuto", _publicoPorMinuto.ToString());
        builder.UseSetting("RateLimit:LeadsPorContaPorHora", _leadsPorContaPorHora.ToString());
        builder.UseSetting("RateLimit:ClonesDeModeloGlobalPorMinuto", "100000");
        builder.UseSetting("Swagger:Enabled", "false");
        builder.UseSetting("Asaas:WebhookToken", AsaasDeTeste.TokenWebhook);
        builder.UseSetting("Asaas:SaqueToken", AsaasDeTeste.TokenSaque);
        builder.UseSetting("Asaas:DiagnosticoNoNavegador", "true");
        builder.UseSetting("Assinaturas:ControleDiario", "false");
        builder.UseSetting("Storage:Root", Path.Combine(Path.GetTempPath(), "aralu-arquivos-teste", Guid.NewGuid().ToString("N")));
        builder.UseSetting("Storage:MaxImageBytes", "5242880");
        builder.ConfigureLogging(logging => logging.AddProvider(Logs));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IEmailSender<ApplicationUser>>();
            services.AddSingleton<IEmailSender<ApplicationUser>>(Email);
            services.RemoveAll<Project.Application.Negocio.IEnvioEmail>();
            services.AddSingleton<Project.Application.Negocio.IEnvioEmail>(Email);
            services.RemoveAll<IConsultaCep>();
            services.AddSingleton<IConsultaCep, CepDeTeste>();
            services.RemoveAll<Project.Infrastructure.Assinaturas.IAsaas>();
            services.AddSingleton<Project.Infrastructure.Assinaturas.IAsaas>(Asaas);
            services.AddSingleton<Microsoft.AspNetCore.Hosting.IStartupFilter, FalhaNaoTratadaDeTeste>();
            if (_ipConexao is not null)
            {
                services.AddSingleton<Microsoft.AspNetCore.Hosting.IStartupFilter>(new IpDaConexao(System.Net.IPAddress.Parse(_ipConexao)));
            }
        });
    }
}

// O TestServer não tem IP de conexão; simula o Caddy interno chamando a API.
internal sealed class IpDaConexao(System.Net.IPAddress ip) : IStartupFilter
{
    public Action<Microsoft.AspNetCore.Builder.IApplicationBuilder> Configure(Action<Microsoft.AspNetCore.Builder.IApplicationBuilder> proximo) =>
        app =>
        {
            app.Use((contexto, seguinte) =>
            {
                contexto.Connection.RemoteIpAddress = ip;
                return seguinte();
            });
            proximo(app);
        };
}

/// <summary>
/// Rota só dos testes, depois de todo o pipeline do app: lança, sem tratar, a exceção que um SMTP real devolve quando
/// recusa o destinatário (a mensagem do servidor repete o e-mail). Serve para ver o que o handler de exceção grava no log.
/// </summary>
internal sealed class FalhaNaoTratadaDeTeste : IStartupFilter
{
    public const string Rota = "/__teste/falha-nao-tratada";
    public const string EmailDoCliente = "cliente.recusado@exemplo.com";

    public Action<Microsoft.AspNetCore.Builder.IApplicationBuilder> Configure(Action<Microsoft.AspNetCore.Builder.IApplicationBuilder> proximo) =>
        app =>
        {
            proximo(app);
            app.Use((contexto, seguinte) =>
            {
                if (contexto.Request.Path != Rota)
                {
                    return seguinte();
                }

                throw new MailKit.Net.Smtp.SmtpCommandException(
                    MailKit.Net.Smtp.SmtpErrorCode.RecipientNotAccepted,
                    MailKit.Net.Smtp.SmtpStatusCode.MailboxUnavailable,
                    new MimeKit.MailboxAddress("", EmailDoCliente),
                    $"5.1.1 <{EmailDoCliente}>: Recipient address rejected: User unknown in virtual mailbox table");
            });
        };
}
