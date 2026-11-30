using System.Net;
using System.Net.Sockets;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Project.Application.Negocio;
using Project.Domain.Eventos;
using Project.Infrastructure.Assinaturas;
using Project.Infrastructure.Conta;

namespace Project.Tests.Conta;

/// <summary>
/// Card #83 (ressalva do qa): o log de envio de e-mail traz só o modelo e o resultado. Assunto
/// (nome do casal), destinatário e corpo (links, códigos) são dado pessoal e não entram.
/// </summary>
public class EmailLogTests
{
    private const string Casal = "Marina Quintanilha & Rafael Albuquerque";
    private const string Destino = "marina.quintanilha@exemplo.com";

    [Fact]
    public async Task Envio_aceito_registra_so_modelo_e_resultado()
    {
        using var smtp = new SmtpDeTeste();
        var coletor = new ColetorDeLog();
        var envio = Criar(coletor, new EmailOpcoes { Host = "127.0.0.1", Port = smtp.Porta, Username = "caixa@aralu.test", Password = "segredo-123", From = "caixa@aralu.test", StartTls = false });
        var conteudo = AvisoMudancaEvento.Montar(
            new Evento { Nome = Casal },
            "Cerimonial Luz",
            [new MudancaEvento("Data", "10/05/2027", "17/05/2027")],
            "Recado com dado do casal");

        await envio.EnviarAsync(Destino, conteudo, CancellationToken.None);

        // O assunto realmente carrega o nome do casal: é isto que não pode ir para o log.
        Assert.Contains(Casal, conteudo.Assunto, StringComparison.Ordinal);
        Assert.Contains("Mudan", smtp.Recebido, StringComparison.Ordinal);
        var entrada = Assert.Single(coletor.Entradas);
        Assert.Equal(LogLevel.Information, entrada.Nivel);
        Assert.Contains("E-mail aceito pelo SMTP (modelo aviso-mudanca-evento", entrada.Mensagem, StringComparison.Ordinal);
        SemDadoPessoal(coletor, conteudo);
    }

    [Fact]
    public async Task Envio_que_falha_registra_modelo_e_tipo_do_erro_sem_dado_pessoal()
    {
        var coletor = new ColetorDeLog();
        var envio = Criar(coletor, new EmailOpcoes { Host = "127.0.0.1", Port = 1, Username = "caixa@aralu.test", Password = "segredo-123", From = "caixa@aralu.test", StartTls = false });
        var conteudo = AvisoMudancaEvento.Montar(new Evento { Nome = Casal }, null, [new MudancaEvento("Local", "Salão A", "Salão B")], null);

        await Assert.ThrowsAnyAsync<Exception>(() => envio.EnviarAsync(Destino, conteudo, CancellationToken.None));

        var entrada = Assert.Single(coletor.Entradas);
        Assert.Equal(LogLevel.Error, entrada.Nivel);
        Assert.Contains("Falha ao enviar e-mail (modelo aviso-mudanca-evento", entrada.Mensagem, StringComparison.Ordinal);
        SemDadoPessoal(coletor, conteudo);
    }

    [Fact]
    public async Task Destinatario_recusado_pelo_smtp_com_550_nao_deixa_o_endereco_no_log()
    {
        // Caso do qa: o servidor responde "550 5.1.1 <endereço>: Recipient address rejected" e a mensagem repete o e-mail.
        using var smtp = new SmtpDeTeste(recusarDestinatario: true);
        var coletor = new ColetorDeLog();
        var envio = Criar(coletor, new EmailOpcoes { Host = "127.0.0.1", Port = smtp.Porta, Username = "caixa@aralu.test", Password = "segredo-123", From = "caixa@aralu.test", StartTls = false });
        var conteudo = AvisoMudancaEvento.Montar(new Evento { Nome = Casal }, null, [new MudancaEvento("Data", "a", "b")], null);

        var erro = await Assert.ThrowsAsync<MailKit.Net.Smtp.SmtpCommandException>(() => envio.EnviarAsync(Destino, conteudo, CancellationToken.None));

        // A exceção que sobe carrega o endereço (por isso o handler da API não pode registrá-la)...
        Assert.Contains(Destino, erro.Message, StringComparison.Ordinal);
        // ...mas o log do envio traz só o tipo e o código SMTP.
        var entrada = Assert.Single(coletor.Entradas);
        Assert.Equal(LogLevel.Error, entrada.Nivel);
        Assert.Contains("modelo aviso-mudanca-evento", entrada.Mensagem, StringComparison.Ordinal);
        Assert.Contains("SmtpCommandException (SMTP 550)", entrada.Mensagem, StringComparison.Ordinal);
        Assert.DoesNotContain("Recipient address rejected", entrada.Mensagem, StringComparison.Ordinal);
        SemDadoPessoal(coletor, conteudo);
    }

    [Fact]
    public async Task Envio_nao_configurado_diz_a_causa_pelo_tipo_e_nao_registra_o_codigo_de_redefinicao()
    {
        var coletor = new ColetorDeLog();
        var remetente = new MailKitEmailSender(Options.Create(new EmailOpcoes()), new LogDeTeste<MailKitEmailSender>(coletor));

        await Assert.ThrowsAsync<EnvioNaoConfiguradoException>(() =>
            remetente.SendPasswordResetCodeAsync(new ApplicationUser(), Destino, "482913"));

        var entrada = Assert.Single(coletor.Entradas);
        Assert.Contains("modelo codigo-redefinicao-senha", entrada.Mensagem, StringComparison.Ordinal);
        Assert.Contains(nameof(EnvioNaoConfiguradoException), entrada.Mensagem, StringComparison.Ordinal);
        Assert.DoesNotContain("482913", entrada.Mensagem, StringComparison.Ordinal);
        Assert.DoesNotContain(Destino, entrada.Mensagem, StringComparison.Ordinal);
        Assert.Null(entrada.Excecao);
    }

    [Fact]
    public void Todo_modelo_de_e_mail_tem_nome_fixo_e_unico()
    {
        const string link = "https://x/y";
        EmailConteudo[] todos =
        [
            EmailMensagens.ConfirmacaoDeEmail(Destino, link),
            EmailMensagens.RedefinicaoDeSenha(Destino, link),
            EmailMensagens.CodigoDeRedefinicao(Destino, "1"),
            EmailMensagens.ConviteParaEquipe("Bia", Casal, link),
            EmailsAssinatura.TrialAcabando(3, new DateOnly(2027, 1, 1), link),
            EmailsAssinatura.PagamentoConfirmado(10m, null, link),
            EmailsAssinatura.PagamentoEmAtraso(new DateOnly(2027, 1, 1), new DateOnly(2027, 1, 8), link),
            EmailsAssinatura.DescontoAcabando(new DateOnly(2027, 1, 1), 10m, link),
            EmailsAssinatura.UpgradeConfirmado("Pro", 10m, 20m, null, link),
            EmailsAssinatura.DowngradeAgendado("Básico", new DateOnly(2027, 1, 1), 10m, link),
            EmailsAssinatura.DowngradeAplicado("Básico", 10m, link),
            EmailsAssinatura.EstornoSolicitado(149m, Project.Domain.Assinaturas.FormaPagamento.Pix, link),
            AvisoMudancaEvento.Montar(new Evento { Nome = Casal }, null, [new MudancaEvento("Data", "a", "b")], null),
        ];

        foreach (var conteudo in todos)
        {
            Assert.False(string.IsNullOrWhiteSpace(conteudo.Modelo), conteudo.Assunto);
            Assert.Matches("^[a-z]+(-[a-z]+)*$", conteudo.Modelo!);
        }

        Assert.Equal(todos.Length, todos.Select(item => item.Modelo).Distinct().Count());
    }

    private static MailKitEnvioEmail Criar(ColetorDeLog coletor, EmailOpcoes opcoes) =>
        new(Options.Create(opcoes), new LogDeTeste<MailKitEmailSender>(coletor), new ConfigurationBuilder().Build());

    private static void SemDadoPessoal(ColetorDeLog coletor, EmailConteudo conteudo)
    {
        var tudo = string.Join('\n', coletor.Entradas.Select(item => item.Mensagem + " " + string.Join(" ", item.Campos.Values)));
        Assert.DoesNotContain("Marina", tudo, StringComparison.Ordinal);
        Assert.DoesNotContain("Rafael", tudo, StringComparison.Ordinal);
        Assert.DoesNotContain(Destino, tudo, StringComparison.Ordinal);
        Assert.DoesNotContain("exemplo.com", tudo, StringComparison.Ordinal);
        Assert.DoesNotContain(conteudo.Assunto, tudo, StringComparison.Ordinal);
        Assert.DoesNotContain("evento", tudo.Replace("aviso-mudanca-evento", ""), StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("segredo-123", tudo, StringComparison.Ordinal);
        Assert.All(coletor.Entradas, item => Assert.Null(item.Excecao));
    }

    private sealed record Entrada(LogLevel Nivel, string Mensagem, Exception? Excecao, IReadOnlyDictionary<string, string?> Campos);

    private sealed class ColetorDeLog
    {
        private readonly List<Entrada> _entradas = [];

        public IReadOnlyList<Entrada> Entradas
        {
            get
            {
                lock (_entradas)
                {
                    return _entradas.ToArray();
                }
            }
        }

        public void Adicionar(Entrada entrada)
        {
            lock (_entradas)
            {
                _entradas.Add(entrada);
            }
        }
    }

    private sealed class LogDeTeste<T>(ColetorDeLog coletor) : ILogger<T>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
        {
            var campos = state is IEnumerable<KeyValuePair<string, object?>> pares
                ? pares.GroupBy(par => par.Key).ToDictionary(grupo => grupo.Key, grupo => grupo.Last().Value?.ToString())
                : new Dictionary<string, string?>();
            coletor.Adicionar(new Entrada(logLevel, formatter(state, exception), exception, campos));
        }
    }

    /// <summary>SMTP mínimo em memória (sem TLS): aceita uma mensagem e guarda o que recebeu; com <c>recusarDestinatario</c>, responde 550 ao RCPT.</summary>
    private sealed class SmtpDeTeste : IDisposable
    {
        private readonly bool _recusarDestinatario;
        private readonly TcpListener _servidor = new(IPAddress.Loopback, 0);
        private readonly StringBuilder _recebido = new();
        private readonly Task _tarefa;

        public SmtpDeTeste(bool recusarDestinatario = false)
        {
            _recusarDestinatario = recusarDestinatario;
            _servidor.Start();
            _tarefa = Task.Run(AtenderAsync);
        }

        public int Porta => ((IPEndPoint)_servidor.LocalEndpoint).Port;

        public string Recebido
        {
            get
            {
                _tarefa.Wait(TimeSpan.FromSeconds(10));
                lock (_recebido)
                {
                    return _recebido.ToString();
                }
            }
        }

        private async Task AtenderAsync()
        {
            using var cliente = await _servidor.AcceptTcpClientAsync();
            using var fluxo = cliente.GetStream();
            using var leitor = new StreamReader(fluxo, Encoding.UTF8);
            using var escritor = new StreamWriter(fluxo, new UTF8Encoding(false)) { NewLine = "\r\n", AutoFlush = true };
            await escritor.WriteLineAsync("220 aralu.test pronto");
            var emDados = false;
            while (await leitor.ReadLineAsync() is { } linha)
            {
                if (emDados)
                {
                    if (linha == ".")
                    {
                        emDados = false;
                        await escritor.WriteLineAsync("250 aceito");
                    }
                    else
                    {
                        lock (_recebido)
                        {
                            _recebido.AppendLine(linha);
                        }
                    }

                    continue;
                }

                if (linha.StartsWith("EHLO", StringComparison.OrdinalIgnoreCase) || linha.StartsWith("HELO", StringComparison.OrdinalIgnoreCase))
                {
                    await escritor.WriteLineAsync("250-aralu.test");
                    await escritor.WriteLineAsync("250-AUTH PLAIN LOGIN");
                    await escritor.WriteLineAsync("250 8BITMIME");
                }
                else if (linha.StartsWith("AUTH", StringComparison.OrdinalIgnoreCase))
                {
                    await escritor.WriteLineAsync("235 autenticado");
                }
                else if (_recusarDestinatario && linha.StartsWith("RCPT TO", StringComparison.OrdinalIgnoreCase))
                {
                    // Como servidores reais: a recusa repete o endereço na mensagem.
                    await escritor.WriteLineAsync($"550 5.1.1 {linha[8..]}: Recipient address rejected: User unknown in virtual mailbox table");
                }
                else if (linha.StartsWith("DATA", StringComparison.OrdinalIgnoreCase))
                {
                    emDados = true;
                    await escritor.WriteLineAsync("354 envie");
                }
                else if (linha.StartsWith("QUIT", StringComparison.OrdinalIgnoreCase))
                {
                    await escritor.WriteLineAsync("221 tchau");
                    return;
                }
                else
                {
                    await escritor.WriteLineAsync("250 ok");
                }
            }
        }

        public void Dispose() => _servidor.Stop();
    }
}
