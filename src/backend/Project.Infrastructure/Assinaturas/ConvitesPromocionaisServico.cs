using System.Globalization;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Project.Application.Comum;
using Project.Domain.Assinaturas;
using Project.Domain.Comum;
using Project.Infrastructure.Persistencia;

namespace Project.Infrastructure.Assinaturas;

/// <summary>Pedido do Admin. Desconto em % (<c>DescontoPercentual</c>) ou em R$ (<c>DescontoValor</c>), com os meses.</summary>
public sealed record ConvitePedido(
    string? Codigo,
    string? Nome,
    Guid? PlanoId,
    int? DiasDeTrial,
    decimal? DescontoPercentual,
    decimal? DescontoValor,
    int? MesesDeDesconto,
    int? LimiteDeUsos,
    DateOnly? ValidoAte,
    bool? Ativo);

public sealed record ContaDoConvite(Guid ContaId, string? Email, DateTimeOffset CadastradaEm);

public sealed record ConviteLeitura(
    Guid Id,
    string Codigo,
    string Nome,
    Guid PlanoId,
    string Plano,
    decimal ValorDoPlano,
    int DiasDeTrial,
    decimal? DescontoPercentual,
    decimal? DescontoValor,
    int? MesesDeDesconto,
    decimal ValorComDesconto,
    int? LimiteDeUsos,
    int Usos,
    DateOnly? ValidoAte,
    bool Ativo,
    bool Disponivel,
    DateTimeOffset CriadoEm,
    IReadOnlyList<ContaDoConvite> Contas);

/// <summary>
/// O que a tela de cadastro mostra do convite: o plano e a condição, sem quantos usos restam nem quem usou.
/// Sem desconto, <c>ValorComDesconto</c> e <c>MesesDeDesconto</c> vêm nulos.
/// </summary>
public sealed record ConvitePublico(string Nome, string Plano, decimal ValorDoPlano, int DiasDeTrial, decimal? ValorComDesconto, int? MesesDeDesconto);

/// <summary>Links de cadastro com plano, trial e desconto, mantidos pelo Admin da plataforma.</summary>
public sealed partial class ConvitesPromocionaisServico(AppDbContext banco)
{
    private const string Alfabeto = "abcdefghjkmnpqrstuvwxyz23456789";

    [GeneratedRegex("^[a-z0-9](?:[a-z0-9-]{2,38})[a-z0-9]$")]
    private static partial Regex CodigoValido();

    /// <summary>Código como fica gravado: sem espaços, minúsculo. Vazio vira nulo.</summary>
    public static string? Normalizar(string? codigo) =>
        string.IsNullOrWhiteSpace(codigo) ? null : codigo.Trim().ToLowerInvariant();

    /// <summary>
    /// Convite que aceita cadastro agora, com o plano em que a conta vai nascer. Nulo quando o link não existe, foi desligado,
    /// venceu, esgotou ou o plano dele foi desativado (sem dizer o motivo a quem não é Admin).
    /// </summary>
    public async Task<(ConvitePromocional Convite, Plano Plano)?> DisponivelAsync(string? codigo, DateOnly hoje, CancellationToken ct)
    {
        if (Normalizar(codigo) is not { } normalizado)
        {
            return null;
        }

        var convite = await banco.ConvitesPromocionais.AsNoTracking().FirstOrDefaultAsync(item => item.Codigo == normalizado, ct);
        if (convite is null || !convite.Disponivel(hoje))
        {
            return null;
        }

        var plano = await PlanoDoConviteAsync(convite, ct);
        return plano is { Ativo: true } ? (convite, plano) : null;
    }

    public async Task<ConvitePublico?> PublicoAsync(string? codigo, CancellationToken ct)
    {
        if (await DisponivelAsync(codigo, HorarioBrasil.Data(Relogio.Agora), ct) is not var (convite, plano))
        {
            return null;
        }

        return new ConvitePublico(
            convite.Nome,
            plano.Nome,
            plano.ValorMensal,
            convite.DiasDeTrial,
            convite.TemDesconto ? convite.ValorComDesconto(plano.ValorMensal) : null,
            convite.TemDesconto ? convite.MesesDeDesconto : null);
    }

    public async Task<IReadOnlyList<ConviteLeitura>> ListarAsync(CancellationToken ct)
    {
        var convites = await banco.ConvitesPromocionais.AsNoTracking().OrderByDescending(item => item.CriadoEm).ToListAsync(ct);
        var planos = await banco.Planos.AsNoTracking().ToListAsync(ct);
        var padrao = planos.Single(item => item.Padrao);
        var contas = await banco.Assinaturas.AsNoTracking().IgnoreQueryFilters()
            .Where(item => item.ConvitePromocionalId != null)
            .Join(banco.Contas.IgnoreQueryFilters(), item => item.ContaId, conta => conta.Id, (item, conta) => new { item.ConvitePromocionalId, conta.Id, conta.DonoUsuarioId, conta.CriadaEm })
            .Join(banco.Users, item => item.DonoUsuarioId, usuario => usuario.Id, (item, usuario) => new { item.ConvitePromocionalId, item.Id, usuario.Email, item.CriadaEm })
            .ToListAsync(ct);
        var hoje = HorarioBrasil.Data(Relogio.Agora);
        return convites.Select(convite =>
            {
                var plano = planos.FirstOrDefault(item => item.Id == convite.PlanoId) ?? padrao;
                var usaram = contas.Where(item => item.ConvitePromocionalId == convite.Id)
                    .OrderBy(item => item.CriadaEm)
                    .Select(item => new ContaDoConvite(item.Id, item.Email, item.CriadaEm))
                    .ToList();
                return Ler(convite, plano, hoje, usaram);
            })
            .ToList();
    }

    public async Task<Resultado<ConviteLeitura>> SalvarAsync(Guid? id, ConvitePedido pedido, DateTimeOffset agora, CancellationToken ct)
    {
        var convite = id is Guid existente
            ? await banco.ConvitesPromocionais.FirstOrDefaultAsync(item => item.Id == existente, ct)
            : new ConvitePromocional { Id = Guid.NewGuid(), CriadoEm = agora };
        if (convite is null)
        {
            return Resultado<ConviteLeitura>.Erro(Codigos.Indisponivel, "Convite não encontrado.");
        }

        var nome = Texto.Limpo(pedido.Nome);
        if (nome is null || nome.Length > 80)
        {
            return Erro("Informe o nome do convite (até 80 caracteres).");
        }

        var plano = pedido.PlanoId is Guid planoId
            ? await banco.Planos.AsNoTracking().FirstOrDefaultAsync(item => item.Id == planoId, ct)
            : await banco.Planos.AsNoTracking().SingleAsync(item => item.Padrao, ct);
        if (plano is null)
        {
            return Erro("Escolha um plano que exista.");
        }

        if (!plano.Ativo)
        {
            return Erro($"O plano {plano.Nome} está inativo. Ative o plano ou escolha outro.");
        }

        var dias = pedido.DiasDeTrial ?? Assinatura.DiasDeTrial;
        if (dias is < 1 or > ConvitePromocional.MaxDiasDeTrial)
        {
            return Erro($"Os dias de teste devem ficar entre 1 e {ConvitePromocional.MaxDiasDeTrial}.");
        }

        if (pedido.DescontoPercentual is not null && pedido.DescontoValor is not null)
        {
            return Erro("Escolha o desconto em % ou em R$, não os dois.");
        }

        var temDesconto = pedido.DescontoPercentual is not null || pedido.DescontoValor is not null;
        if (temDesconto != pedido.MesesDeDesconto is not null)
        {
            return Erro("Informe o desconto e por quantos meses ele vale, ou deixe os dois em branco.");
        }

        if (pedido.DescontoPercentual is decimal percentual && (percentual < 1 || percentual > 100))
        {
            return Erro("O desconto deve ficar entre 1% e 100%.");
        }

        if (pedido.DescontoValor is decimal emReais && (emReais <= 0 || emReais > plano.ValorMensal))
        {
            var pt = CultureInfo.GetCultureInfo("pt-BR");
            return Erro($"O desconto em R$ deve ser maior que zero e até o valor do plano {plano.Nome} (R$ {plano.ValorMensal.ToString("N2", pt)}).");
        }

        if (pedido.MesesDeDesconto is < 1 or > ConvitePromocional.MaxMesesDeDesconto)
        {
            return Erro($"Os meses com desconto devem ficar entre 1 e {ConvitePromocional.MaxMesesDeDesconto}.");
        }

        if (pedido.LimiteDeUsos is < 1)
        {
            return Erro("O limite de cadastros deve ser 1 ou mais, ou fique em branco para não ter limite.");
        }

        if (pedido.LimiteDeUsos is int limite && limite < convite.Usos)
        {
            return Erro($"O link já foi usado {convite.Usos} vezes; o limite não pode ser menor que isso.");
        }

        // O código só é escolhido na criação: mudar depois quebraria o link já enviado.
        if (id is null)
        {
            var codigo = Normalizar(pedido.Codigo);
            if (codigo is not null && !CodigoValido().IsMatch(codigo))
            {
                return Erro("O código deve ter de 4 a 40 caracteres: letras sem acento, números e hífen.");
            }

            codigo ??= await GerarCodigoAsync(ct);
            if (await banco.ConvitesPromocionais.AnyAsync(item => item.Codigo == codigo, ct))
            {
                return Erro("Já existe um convite com este código.");
            }

            convite.Codigo = codigo;
            banco.ConvitesPromocionais.Add(convite);
        }

        convite.Nome = nome;
        convite.PlanoId = plano.Id;
        convite.DiasDeTrial = dias;
        convite.DescontoPercentual = pedido.DescontoPercentual;
        convite.DescontoValor = pedido.DescontoValor;
        convite.MesesDeDesconto = pedido.MesesDeDesconto;
        convite.LimiteDeUsos = pedido.LimiteDeUsos;
        convite.ValidoAte = pedido.ValidoAte;
        convite.Ativo = pedido.Ativo ?? true;
        convite.AtualizadoEm = agora;
        await banco.SaveChangesAsync(ct);

        var lido = (await ListarAsync(ct)).First(item => item.Id == convite.Id);
        return Resultado<ConviteLeitura>.Sucesso(lido);
    }

    private async Task<Plano?> PlanoDoConviteAsync(ConvitePromocional convite, CancellationToken ct) =>
        convite.PlanoId is Guid planoId
            ? await banco.Planos.AsNoTracking().FirstOrDefaultAsync(item => item.Id == planoId, ct)
            : await banco.Planos.AsNoTracking().SingleAsync(item => item.Padrao, ct);

    private async Task<string> GerarCodigoAsync(CancellationToken ct)
    {
        while (true)
        {
            var codigo = RandomNumberGenerator.GetString(Alfabeto, 10);
            if (!await banco.ConvitesPromocionais.AnyAsync(item => item.Codigo == codigo, ct))
            {
                return codigo;
            }
        }
    }

    private static Resultado<ConviteLeitura> Erro(string mensagem) => Resultado<ConviteLeitura>.Erro(Codigos.Validacao, mensagem);

    private static ConviteLeitura Ler(ConvitePromocional convite, Plano plano, DateOnly hoje, IReadOnlyList<ContaDoConvite> contas) => new(
        convite.Id,
        convite.Codigo,
        convite.Nome,
        plano.Id,
        plano.Nome,
        plano.ValorMensal,
        convite.DiasDeTrial,
        convite.DescontoPercentual,
        convite.DescontoValor,
        convite.MesesDeDesconto,
        convite.ValorComDesconto(plano.ValorMensal),
        convite.LimiteDeUsos,
        convite.Usos,
        convite.ValidoAte,
        convite.Ativo,
        convite.Disponivel(hoje) && plano.Ativo,
        convite.CriadoEm,
        contas);
}
