using System.Net;
using System.Net.Sockets;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Project.Application.Negocio;
using Project.Domain.Eventos;
using Project.Infrastructure.Assinaturas;
using Project.Infrastructure.Conta;

namespace Project.Tests.Conta;

/// <summary>
/// SPEC-078 (card #98): os e-mails da própria Aralu levam no rodapé a linha de suporte e saem com Reply-To do suporte;
/// os e-mails enviados em nome da assessoria ficam como estão.
/// </summary>
public class EmailSuporteTests
{
    private const string Linha = "Dúvidas? Responda a este e-mail ou escreva para suporte@aralu.com.br.";
    private const string Link = "https://app.aralu.com.br/x?usuarioId=1&token=a";

    private static EmailConteudo[] DaAralu() =>
    [
        EmailMensagens.ConfirmacaoDeEmail("ana@exemplo.com", Link),
        EmailMensagens.RedefinicaoDeSenha("ana@exemplo.com", Link),
        EmailMensagens.CodigoDeRedefinicao("ana@exemplo.com", "123456"),
        EmailMensagens.ConviteParaEquipe("Bia", "Cerimonial Luz", Link),
        EmailsAssinatura.TrialAcabando(3, new DateOnly(2027, 1, 1), Link),
        EmailsAssinatura.PagamentoConfirmado(10m, null, Link),
        EmailsAssinatura.PagamentoEmAtraso(new DateOnly(2027, 1, 1), new DateOnly(2027, 1, 8), Link),
        EmailsAssinatura.DescontoAcabando(new DateOnly(2027, 1, 1), 10m, Link),
        EmailsAssinatura.UpgradeConfirmado("Pro", 10m, 20m, null, Link),
        EmailsAssinatura.DowngradeAgendado("Básico", new DateOnly(2027, 1, 1), 10m, Link),
        EmailsAssinatura.DowngradeAplicado("Básico", 10m, Link),
        EmailsAssinatura.EstornoSolicitado(149m, Project.Domain.Assinaturas.FormaPagamento.Pix, Link),
    ];

    private static EmailConteudo DaAssessoria() =>
        AvisoMudancaEvento.Montar(new Evento { Nome = "Casamento Ana e Bia" }, "Cerimonial Luz", [new MudancaEvento("Data", "10/05/2027", "17/05/2027")], null);

    [Fact]
    public void Todo_email_da_aralu_leva_a_linha_de_suporte_no_html_e_no_texto_depois_do_motivo()
    {
        foreach (var conteudo in DaAralu())
        {
            Assert.True(conteudo.DaAralu, conteudo.Assunto);

            var html = EmailModelo.Html(conteudo, "https://app.aralu.com.br");
            Assert.Contains("Dúvidas? Responda a este e-mail ou escreva para <a href=\"mailto:suporte@aralu.com.br\"", html, StringComparison.Ordinal);
            Assert.Contains(">suporte@aralu.com.br</a>.", html, StringComparison.Ordinal);
            Assert.True(html.IndexOf("Tudo em dia", StringComparison.Ordinal) < html.IndexOf("Dúvidas?", StringComparison.Ordinal));
            if (!string.IsNullOrWhiteSpace(conteudo.Motivo))
            {
                Assert.True(html.IndexOf(System.Net.WebUtility.HtmlEncode(conteudo.Motivo), StringComparison.Ordinal) < html.IndexOf("Dúvidas?", StringComparison.Ordinal));
            }

            var texto = EmailModelo.Texto(conteudo);
            Assert.Contains(Linha, texto, StringComparison.Ordinal);
            Assert.True(texto.IndexOf("Aralu · Tudo em dia", StringComparison.Ordinal) < texto.IndexOf(Linha, StringComparison.Ordinal));
            Assert.EndsWith(Linha + "\n", texto, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void Todo_email_da_aralu_preenche_os_dois_campos_DaAralu_e_Modelo_e_o_da_assessoria_so_o_Modelo()
    {
        foreach (var conteudo in DaAralu())
        {
            Assert.True(conteudo.DaAralu, conteudo.Assunto);
            Assert.False(string.IsNullOrWhiteSpace(conteudo.Modelo), conteudo.Assunto);
        }

        var assessoria = DaAssessoria();
        Assert.False(assessoria.DaAralu);
        Assert.False(string.IsNullOrWhiteSpace(assessoria.Modelo));
    }

    [Fact]
    public void Email_em_nome_da_assessoria_nao_leva_o_suporte_da_aralu()
    {
        var conteudo = DaAssessoria();

        Assert.False(conteudo.DaAralu);
        Assert.DoesNotContain("suporte@aralu.com.br", EmailModelo.Html(conteudo, "https://app.aralu.com.br"), StringComparison.Ordinal);
        Assert.DoesNotContain("suporte@aralu.com.br", EmailModelo.Texto(conteudo), StringComparison.Ordinal);
        Assert.DoesNotContain("Dúvidas?", EmailModelo.Texto(conteudo), StringComparison.Ordinal);
    }

    [Fact]
    public void Endereco_de_suporte_e_um_so_e_a_linha_do_rodape_o_usa()
    {
        Assert.Equal("suporte@aralu.com.br", SuporteAralu.Email);
        Assert.Equal(Linha, SuporteAralu.LinhaDoRodape);
        // O endereço de contato antigo não existe mais; montado em partes para ele não voltar ao repositório nem por aqui.
        Assert.DoesNotContain("contato" + "@aralu", SuporteAralu.LinhaDoRodape, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Email_da_aralu_sai_com_reply_to_do_suporte_e_o_da_assessoria_sem()
    {
        using var smtp = new SmtpDeTeste();
        var opcoes = Options.Create(new EmailOpcoes { Host = "127.0.0.1", Port = smtp.Porta, Username = "caixa@aralu.test", Password = "segredo-123", From = "caixa@aralu.test", StartTls = false });
        var configuracao = new ConfigurationBuilder().Build();

        await new MailKitEmailSender(opcoes, NullLogger<MailKitEmailSender>.Instance, configuracao)
            .SendPasswordResetCodeAsync(new ApplicationUser(), "ana@exemplo.com", "482913");
        var daAralu = smtp.Recebido;

        using var smtpAssessoria = new SmtpDeTeste();
        var opcoesAssessoria = Options.Create(new EmailOpcoes { Host = "127.0.0.1", Port = smtpAssessoria.Porta, Username = "caixa@aralu.test", Password = "segredo-123", From = "caixa@aralu.test", StartTls = false });
        await new MailKitEnvioEmail(opcoesAssessoria, NullLogger<MailKitEmailSender>.Instance, configuracao)
            .EnviarAsync("cliente@exemplo.com", DaAssessoria(), CancellationToken.None);
        var daAssessoria = smtpAssessoria.Recebido;

        Assert.Contains("Reply-To: suporte@aralu.com.br", daAralu, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Reply-To:", daAssessoria, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("From: caixa@aralu.test", daAssessoria, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>SMTP mínimo em memória (sem TLS): aceita uma mensagem e guarda o que recebeu.</summary>
    private sealed class SmtpDeTeste : IDisposable
    {
        private readonly TcpListener _servidor = new(IPAddress.Loopback, 0);
        private readonly StringBuilder _recebido = new();
        private readonly Task _tarefa;

        public SmtpDeTeste()
        {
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
