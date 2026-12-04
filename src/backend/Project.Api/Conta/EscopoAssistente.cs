using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Project.Application.Comum;
using Project.Application.Conta;
using Project.Domain.Clientes;
using Project.Domain.Contratos;
using Project.Domain.Dinheiro;
using Project.Domain.Equipe;
using Project.Domain.Eventos;
using Project.Domain.Fornecedores;
using Project.Domain.Funil;
using Project.Domain.Modelos;
using Project.Domain.Perfil;
using Project.Domain.Tarefas;
using Project.Infrastructure.Persistencia;

namespace Project.Api.Conta;

/// <summary>Alcance de eventos do grupo (SPEC-062 §9): "só os eventos em que estou atribuído".</summary>
public static class EscopoAssistente
{
    public static bool Restrito(ClaimsPrincipal usuario) =>
        usuario.IsInRole(Papeis.Assistant) && usuario.FindFirstValue(EquipeEndpoints.ClaimVeTodos) != "true";

    public static Guid? MembroId(ClaimsPrincipal usuario) =>
        Guid.TryParse(usuario.FindFirstValue(ContaClaims.MembroId), out var id) ? id : null;

    /// <summary>Membro (não Dono) do pedido: quem cria um evento fica atribuído a ele.</summary>
    public static Guid? MembroQueCria(ClaimsPrincipal usuario) =>
        usuario.IsInRole(Papeis.Assistant) ? MembroId(usuario) : null;

    /// <summary>Eventos liberados; nulo quando a pessoa vê todos.</summary>
    public static async Task<HashSet<Guid>?> LiberadosAsync(ClaimsPrincipal usuario, AppDbContext banco, CancellationToken ct)
    {
        if (!Restrito(usuario))
        {
            return null;
        }

        if (MembroId(usuario) is not Guid membro)
        {
            return [];
        }

        var ids = await banco.EventosMembros.AsNoTracking()
            .Where(item => item.MembroId == membro)
            .Select(item => item.EventoId)
            .ToListAsync(ct);
        return ids.ToHashSet();
    }

    /// <summary>
    /// Abre o arquivo só se a assistente puder ver o recurso a que ele pertence (SPEC-062 §9): o módulo do
    /// recurso (contrato, comprovante, anexo de tarefa, foto de cliente...) e, quando o recurso é de um
    /// evento, o evento liberado para ela. Dona e administradora abrem tudo da conta. Arquivo sem recurso
    /// (enviado e ainda não anexado) segue liberado, para a prévia logo depois do envio.
    /// </summary>
    public static async Task<bool> PodeAbrirArquivoAsync(ClaimsPrincipal usuario, AppDbContext banco, Guid arquivoId, CancellationToken ct)
    {
        if (!usuario.IsInRole(Papeis.Assistant))
        {
            return true;
        }

        var donos = await DonosDoArquivoAsync(banco, arquivoId, ct);
        if (donos.Count == 0)
        {
            return true;
        }

        var liberados = await LiberadosAsync(usuario, banco, ct);
        // Any, não All: há um fluxo de propósito em que o mesmo ArquivoId fica em dois recursos de módulos diferentes.
        // ContratoFunilServico.CriarAsync copia a logo e o fundo do modelo de contrato da conta (só da dona) para o
        // contrato do funil (Orçamentos e contratos). Com All, a assistente veria o contrato sem a logo. Quem pode ver
        // um dos recursos já vê o arquivo na tela dele.
        return donos.Any(dono => dono.Libera(usuario, liberados));
    }

    /// <summary>
    /// Recurso que guarda o arquivo: o módulo que a rota dele exige (o mesmo de <see cref="PermissaoPorRota"/>) e o evento,
    /// quando há. <paramref name="SoDono"/>: recurso de rota só da dona (modelo de contrato da conta).
    /// Sem módulo e sem <paramref name="SoDono"/>, o recurso não depende de grupo (foto do perfil).
    /// </summary>
    private sealed record DonoDoArquivo(Modulo? Modulo, Guid? EventoId = null, bool SoDono = false)
    {
        public bool Libera(ClaimsPrincipal usuario, HashSet<Guid>? liberados)
        {
            if (SoDono)
            {
                return false;
            }

            if (Modulo is Modulo modulo && !EquipeEndpoints.Pode(usuario, modulo, AcaoModulo.Ver))
            {
                return false;
            }

            return EventoId is not Guid evento || liberados is null || liberados.Contains(evento);
        }
    }

    /// <summary>Uma consulta por coluna que aponta para a tabela Arquivos (Mapa.Arquivo&lt;T&gt;). Coluna nova pede linha nova aqui.</summary>
    private static async Task<List<DonoDoArquivo>> DonosDoArquivoAsync(AppDbContext banco, Guid arquivoId, CancellationToken ct)
    {
        var donos = new List<DonoDoArquivo>();

        async Task<bool> Existe<T>(System.Linq.Expressions.Expression<Func<T, bool>> filtro) where T : class =>
            await banco.Set<T>().AsNoTracking().AnyAsync(filtro, ct);

        if (await Existe<Cliente>(item => item.FotoId == arquivoId))
        {
            donos.Add(new(Modulo.Clientes));
        }

        if (await Existe<Fornecedor>(item => item.FotoId == arquivoId) || await Existe<OrcamentoFornecedor>(item => item.AnexoId == arquivoId))
        {
            donos.Add(new(Modulo.Fornecedores));
        }

        if (await Existe<PerfilAssessoria>(item => item.FotoId == arquivoId))
        {
            donos.Add(new(null));
        }

        if (await Existe<ItemInspiracao>(item => item.ArquivoId == arquivoId))
        {
            donos.Add(new(Modulo.Modelos));
        }

        if (await Existe<ContratoConta>(item => item.LogoArquivoId == arquivoId || item.FundoArquivoId == arquivoId || item.WordArquivoId == arquivoId))
        {
            donos.Add(new(null, SoDono: true));
        }

        if (await Existe<ContratoFunil>(item => item.DocumentoArquivoId == arquivoId || item.LogoArquivoId == arquivoId || item.FundoArquivoId == arquivoId || item.AssinadoArquivoId == arquivoId))
        {
            donos.Add(new(Modulo.OrcamentosContratos));
        }

        if (await Existe<TarefaFunil>(item => item.AnexoArquivoId == arquivoId))
        {
            donos.Add(new(Modulo.Funil));
        }

        var eventosDaImagem = await banco.Eventos.AsNoTracking().Where(item => item.ImagemId == arquivoId).Select(item => item.Id).ToListAsync(ct);
        donos.AddRange(eventosDaImagem.Select(evento => new DonoDoArquivo(Modulo.Eventos, evento)));

        var eventosDoAnexo = await banco.Set<AnexoTarefa>().AsNoTracking()
            .Where(item => item.ArquivoId == arquivoId)
            .Join(banco.Tarefas, anexo => anexo.TarefaId, tarefa => tarefa.Id, (anexo, tarefa) => tarefa.EventoId)
            .ToListAsync(ct);
        donos.AddRange(eventosDoAnexo.Select(evento => new DonoDoArquivo(Modulo.Tarefas, evento)));

        // Contrato com o fornecedor: o contrato assinado é do módulo Fornecedores; o comprovante, do Financeiro.
        var assinados = await banco.Set<ContratoFornecedor>().AsNoTracking().Where(item => item.ContratoAssinadoArquivoId == arquivoId).Select(item => item.Id).ToListAsync(ct);
        donos.AddRange((await EventosDosContratosAsync(banco, assinados, ct)).Select(evento => new DonoDoArquivo(Modulo.Fornecedores, evento)));

        var comprovantes = await banco.Set<ContratoFornecedor>().AsNoTracking().Where(item => item.ComprovanteArquivoId == arquivoId).Select(item => item.Id).ToListAsync(ct);
        comprovantes.AddRange(await banco.Set<ParcelaContratoFornecedor>().AsNoTracking()
            .Where(item => item.ComprovanteArquivoId == arquivoId)
            .Select(item => item.ContratoFornecedorId)
            .ToListAsync(ct));
        donos.AddRange((await EventosDosContratosAsync(banco, comprovantes, ct)).Select(evento => new DonoDoArquivo(Modulo.Financeiro, evento)));

        return donos;
    }

    private static async Task<List<Guid>> EventosDosContratosAsync(AppDbContext banco, List<Guid> contratos, CancellationToken ct)
    {
        if (contratos.Count == 0)
        {
            return [];
        }

        return await banco.Set<ContratoFornecedor>().AsNoTracking()
            .Where(item => contratos.Contains(item.Id))
            .Join(banco.Set<FornecedorNoServico>(), contrato => contrato.VinculoId, vinculo => vinculo.Id, (contrato, vinculo) => vinculo.ServicoId)
            .Join(banco.Set<ServicoEvento>(), servico => servico, servicoEvento => servicoEvento.Id, (servico, servicoEvento) => servicoEvento.EventoId)
            .ToListAsync(ct);
    }

    /// <summary>Filtro de grupo: devolve 404 quando a rota aponta para um evento fora do alcance.</summary>
    public static async ValueTask<object?> Filtro(EndpointFilterInvocationContext contexto, EndpointFilterDelegate proximo)
    {
        var http = contexto.HttpContext;
        if (!Restrito(http.User)
            || http.Request.RouteValues["id"] is not string texto
            || !Guid.TryParse(texto, out var id))
        {
            return await proximo(contexto);
        }

        var caminho = http.Request.Path.Value ?? "";
        var banco = http.RequestServices.GetRequiredService<AppDbContext>();
        var ct = http.RequestAborted;
        Guid? eventoId;
        if (caminho.StartsWith("/api/v1/eventos/", StringComparison.Ordinal))
        {
            eventoId = id;
        }
        else if (caminho.StartsWith("/api/v1/tarefas/", StringComparison.Ordinal))
        {
            eventoId = await banco.Tarefas.AsNoTracking().Where(item => item.Id == id).Select(item => (Guid?)item.EventoId).FirstOrDefaultAsync(ct);
        }
        else if (caminho.StartsWith("/api/v1/convites/", StringComparison.Ordinal))
        {
            eventoId = await banco.Convites.AsNoTracking().Where(item => item.Id == id).Select(item => (Guid?)item.EventoId).FirstOrDefaultAsync(ct);
        }
        else if (caminho.StartsWith("/api/v1/convidados/", StringComparison.Ordinal))
        {
            eventoId = await banco.Convidados.AsNoTracking()
                .Where(item => item.Id == id)
                .Join(banco.Convites, convidado => convidado.ConviteId, convite => convite.Id, (convidado, convite) => (Guid?)convite.EventoId)
                .FirstOrDefaultAsync(ct);
        }
        else
        {
            return await proximo(contexto);
        }

        if (eventoId is null)
        {
            return await proximo(contexto);
        }

        var liberados = await LiberadosAsync(http.User, banco, ct);
        return liberados is null || liberados.Contains(eventoId.Value)
            ? await proximo(contexto)
            : Results.Json(new ErroResposta(Codigos.Indisponivel, "Indisponível."), statusCode: StatusCodes.Status404NotFound);
    }
}
