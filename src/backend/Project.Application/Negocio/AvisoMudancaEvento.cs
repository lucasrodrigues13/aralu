using System.Globalization;
using Project.Domain.Clientes;
using Project.Domain.Comum;
using Project.Domain.Eventos;

namespace Project.Application.Negocio;

/// <summary>Uma mudança de data, horário ou local, já em texto para o cliente ler.</summary>
public sealed record MudancaEvento(string Campo, string Antes, string Depois);

public sealed record DestinatarioAviso(string Nome, string Email);

/// <summary>O que o aviso diria se o evento fosse salvo com o pedido (card #83). Nada é gravado nem enviado.</summary>
public sealed record PreviaAvisoMudanca(
    IReadOnlyList<MudancaEvento> Mudancas,
    IReadOnlyList<DestinatarioAviso> Destinatarios,
    string Assunto,
    string Titulo,
    IReadOnlyList<string> Paragrafos,
    string? Nota);

/// <summary>Envio confirmado pela organizadora: as mudanças da prévia e um recado opcional.</summary>
public sealed record EnviarAvisoMudanca(IReadOnlyList<MudancaEvento>? Mudancas, string? Recado);

/// <summary>Resultado do envio: quantos clientes receberam e quantos falharam (só números, sem e-mail).</summary>
public sealed record AvisoMudancaEnviado(int Enviados, int Falhas = 0);

/// <summary>
/// Aviso ao cliente quando a data, o horário ou o local do evento muda (card #83). Substitui as antigas
/// opções "Notificar clientes / assistentes / assessor(a)", que eram gravadas mas não disparavam nada:
/// agora a organizadora decide a cada mudança, vendo a mensagem antes.
/// </summary>
public static class AvisoMudancaEvento
{
    public const string ADefinir = "a definir";
    public const int MaximoMudancas = 6;
    public const int MaximoTexto = 300;
    public const int MaximoRecado = 1000;

    private static readonly CultureInfo Pt = CultureInfo.GetCultureInfo("pt-BR");

    /// <summary>Compara o evento gravado com os valores novos (locais já normalizados pelo CEP).</summary>
    public static IReadOnlyList<MudancaEvento> Comparar(
        Evento evento,
        DateOnly? data,
        TimeOnly? hora,
        LocalEvento cerimonia,
        LocalEvento recepcao)
    {
        var mudancas = new List<MudancaEvento>();
        Adicionar(mudancas, "Data", Data(evento.Data), Data(data));
        Adicionar(mudancas, "Horário", Hora(evento.Hora), Hora(hora));

        var antesCerimonia = evento.Cerimonia ?? new LocalEvento();
        var antesRecepcao = evento.Recepcao ?? new LocalEvento();
        if (RotulosDosLocais(evento.Tipo) is var (primeiro, segundo))
        {
            Adicionar(mudancas, primeiro, Local(antesCerimonia), Local(cerimonia));
            Adicionar(mudancas, segundo, Local(antesRecepcao), Local(recepcao));
        }
        else
        {
            // Tipo com um local só usa a recepção; evento antigo pode ter o local na cerimônia (card #67).
            Adicionar(mudancas, "Local", Local(Principal(antesCerimonia, antesRecepcao)), Local(Principal(cerimonia, recepcao)));
        }

        return mudancas;
    }

    /// <summary>Clientes do evento com e-mail, sem repetir o mesmo endereço.</summary>
    public static IReadOnlyList<DestinatarioAviso> Destinatarios(IEnumerable<Cliente> clientes) =>
        clientes
            .Where(cliente => !Texto.Vazio(cliente.Email))
            .Select(cliente => new DestinatarioAviso(cliente.Nome, cliente.Email.Trim()))
            .DistinctBy(destino => destino.Email, StringComparer.OrdinalIgnoreCase)
            .ToArray();

    public static EmailConteudo Montar(Evento evento, string? empresa, IReadOnlyList<MudancaEvento> mudancas, string? recado) =>
        Montar(evento.Nome, empresa, mudancas, recado);

    /// <summary>Com o nome dado: a prévia usa o nome que vai ser gravado, o mesmo do e-mail enviado depois da gravação.</summary>
    public static EmailConteudo Montar(string nomeDoEvento, string? empresa, IReadOnlyList<MudancaEvento> mudancas, string? recado)
    {
        var quem = Texto.Limpo(empresa);
        var paragrafos = new List<string>
        {
            quem is null
                ? $"Os dados do evento {nomeDoEvento} foram atualizados:"
                : $"{quem} atualizou os dados do evento {nomeDoEvento}:",
        };
        paragrafos.AddRange(mudancas.Select(Linha));
        if (Texto.Limpo(recado) is { } texto)
        {
            paragrafos.Add(texto);
        }

        return new EmailConteudo(
            $"Mudança no evento {nomeDoEvento}",
            mudancas.Count > 0 ? Linha(mudancas[0]) : $"Os dados do evento {nomeDoEvento} foram atualizados.",
            "Mudança no evento",
            paragrafos,
            Nota: quem is null ? "Qualquer dúvida, fale com a organização do evento." : $"Qualquer dúvida, fale com {quem}.",
            Motivo: $"Você recebeu este e-mail porque é cliente do evento {nomeDoEvento}.",
            Modelo: "aviso-mudanca-evento");
    }

    /// <summary>Confere o que volta da tela antes de virar e-mail; null quando está tudo certo.</summary>
    public static string? Validar(EnviarAvisoMudanca pedido)
    {
        var mudancas = pedido.Mudancas ?? [];
        if (mudancas.Count == 0)
        {
            return "Nenhuma mudança para avisar.";
        }

        if (mudancas.Count > MaximoMudancas
            || mudancas.Any(item => Texto.Vazio(item.Campo)
                || item.Campo.Length > MaximoTexto
                || (item.Antes ?? "").Length > MaximoTexto
                || (item.Depois ?? "").Length > MaximoTexto))
        {
            return "Mudanças inválidas.";
        }

        return (pedido.Recado ?? "").Length > MaximoRecado
            ? $"O recado pode ter até {MaximoRecado} caracteres."
            : null;
    }

    private static string Linha(MudancaEvento mudanca) => $"{mudanca.Campo}: {mudanca.Depois} (antes: {mudanca.Antes}).";

    private static void Adicionar(List<MudancaEvento> mudancas, string campo, string antes, string depois)
    {
        if (!string.Equals(antes, depois, StringComparison.OrdinalIgnoreCase))
        {
            mudancas.Add(new MudancaEvento(campo, antes, depois));
        }
    }

    /// <summary>Mesmos rótulos da tela (campos-por-tipo.ts); null = tipo com um local só.</summary>
    private static (string Primeiro, string Segundo)? RotulosDosLocais(TipoEvento tipo) => tipo switch
    {
        TipoEvento.Casamento => ("Cerimônia", "Recepção"),
        TipoEvento.Formatura => ("Colação", "Festa"),
        _ => null,
    };

    internal static LocalEvento Principal(LocalEvento cerimonia, LocalEvento recepcao) =>
        Local(recepcao) == ADefinir ? cerimonia : recepcao;

    private static string Data(DateOnly? data) => data?.ToString("dd/MM/yyyy", Pt) ?? ADefinir;

    private static string Hora(TimeOnly? hora) => hora?.ToString("HH:mm", Pt) ?? ADefinir;

    /// <summary>"Espaço Jardim, Rua das Flores, 120, Centro, Campinas/SP"; vazio vira "a definir".</summary>
    internal static string Local(LocalEvento local)
    {
        var rua = string.Join(", ", new[] { local.Endereco, local.Numero }.Select(Texto.Limpo).OfType<string>());
        var cidade = string.Join("/", new[] { local.Cidade, local.Estado }.Select(Texto.Limpo).OfType<string>());
        var partes = new[] { Texto.Limpo(local.Nome), Texto.Limpo(rua), Texto.Limpo(local.Bairro), Texto.Limpo(cidade) }
            .OfType<string>()
            .ToArray();
        return partes.Length == 0 ? ADefinir : string.Join(", ", partes);
    }
}
