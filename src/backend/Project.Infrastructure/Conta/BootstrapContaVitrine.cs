using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Project.Application.Comum;
using Project.Application.Conta;
using Project.Domain.Equipe;
using Project.Infrastructure.Persistencia;

namespace Project.Infrastructure.Conta;

/// <summary>
/// Garante a conta vitrine da plataforma (SPEC-084): a conta onde o Admin monta os modelos globais.
/// Roda em toda inicialização e não faz nada se a conta já existe. A dona é um usuário de serviço sem senha e
/// com o login bloqueado para sempre: só o Admin chega à conta, operando como ela (cabeçalho X-Aralu-Conta).
/// A conta não tem assinatura, então fica fora do controle diário, da cobrança e dos números do Admin.
/// </summary>
public sealed class BootstrapContaVitrine(AppDbContext banco, UserManager<ApplicationUser> usuarios)
{
    /// <summary>Domínio reservado (.invalid): nenhum e-mail chega a este endereço.</summary>
    public const string EmailDeServico = "vitrine@aralu.invalid";

    public async Task ExecutarAsync(CancellationToken ct = default)
    {
        if (await banco.Contas.AnyAsync(conta => conta.Vitrine, ct))
        {
            return;
        }

        await using var transacao = await banco.Database.BeginTransactionAsync(ct);
        try
        {
            var usuario = await usuarios.FindByEmailAsync(EmailDeServico);
            if (usuario is null)
            {
                usuario = new ApplicationUser
                {
                    UserName = EmailDeServico,
                    Email = EmailDeServico,
                    EmailConfirmed = true,
                    LockoutEnabled = true,
                    LockoutEnd = DateTimeOffset.MaxValue,
                };
                Exigir(await usuarios.CreateAsync(usuario));
                Exigir(await usuarios.AddToRoleAsync(usuario, Papeis.Organizer));
            }

            var agora = Relogio.Agora;
            var contaId = Guid.Parse(usuario.Id);
            banco.Contas.Add(new ContaAssessoria { Id = contaId, DonoUsuarioId = usuario.Id, CriadaEm = agora, Vitrine = true });
            banco.Grupos.AddRange(GruposPadrao.Criar(contaId));
            banco.Membros.Add(new MembroConta
            {
                Id = Guid.NewGuid(),
                ContaId = contaId,
                UsuarioId = usuario.Id,
                Tipo = TipoMembro.Dono,
                Nome = "Modelos globais",
                Email = EmailDeServico,
                Situacao = SituacaoMembro.Ativa,
                ConvidadaEm = agora,
                PrimeiroAcessoEm = agora,
            });
            await banco.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);
        }
        catch (Exception erro) when (erro is DbUpdateException or InvalidOperationException)
        {
            // Outra instância criou a vitrine ao mesmo tempo (índice único): o que foi feito aqui é desfeito.
            await transacao.RollbackAsync(ct);
            banco.DescartarAlteracoes();
            if (!await banco.Contas.AnyAsync(conta => conta.Vitrine, ct))
            {
                throw;
            }
        }
    }

    private static void Exigir(IdentityResult resultado)
    {
        if (!resultado.Succeeded)
        {
            throw new InvalidOperationException("Não foi possível preparar a conta vitrine: " + string.Join("; ", resultado.Errors.Select(erro => erro.Code)));
        }
    }
}
