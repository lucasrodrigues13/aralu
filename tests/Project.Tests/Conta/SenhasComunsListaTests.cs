using System.Text;
using System.Text.RegularExpressions;
using Project.Infrastructure.Conta;

namespace Project.Tests.Conta;

/// <summary>
/// SPEC-076 (card #92): a lista de senhas comuns tem uma fonte só (senhas-comuns.txt, embutida no backend) e o frontend
/// usa uma cópia gerada dela por scripts/gerar-senhas-comuns.sh. Aqui: a fonte está limpa e as duas listas são iguais.
/// </summary>
public partial class SenhasComunsListaTests
{
    [GeneratedRegex(@"^  '(.*)',$")]
    private static partial Regex LinhaDoTs();

    private static IReadOnlyList<string> Fonte()
    {
        using var fluxo = typeof(SenhaComumValidador).Assembly.GetManifestResourceStream("Project.Infrastructure.Conta.senhas-comuns.txt")!;
        using var leitor = new StreamReader(fluxo, Encoding.UTF8);
        return leitor.ReadToEnd().Split('\n').Select(linha => linha.TrimEnd('\r')).Where(linha => linha.Length > 0 && !linha.StartsWith('#')).ToArray();
    }

    private static string RaizDoRepositorio()
    {
        for (var pasta = new DirectoryInfo(AppContext.BaseDirectory); pasta is not null; pasta = pasta.Parent)
        {
            if (File.Exists(Path.Combine(pasta.FullName, "VERSION")) && Directory.Exists(Path.Combine(pasta.FullName, "src", "backend")))
            {
                return pasta.FullName;
            }
        }

        throw new InvalidOperationException("Não achei a raiz do repositório a partir de " + AppContext.BaseDirectory);
    }

    [Fact]
    public void Lista_nao_tem_resto_de_script_so_senhas()
    {
        // Antes tinha restos do script que montou a lista: print(len(saida), saida.add(...), range(1, "aralu, 13):...
        var suja = Fonte().Where(linha => !Regex.IsMatch(linha, "^[a-z0-9._@!#$%&*+/ -]+$")).ToArray();

        Assert.Empty(suja);
        Assert.DoesNotContain(Fonte(), linha => linha.Contains("saida.", StringComparison.Ordinal) || linha.Contains("print", StringComparison.Ordinal));
    }

    [Fact]
    public void Lista_continua_recusando_as_palavras_de_verdade()
    {
        // A limpeza tira só o lixo; as palavras do setor e as senhas conhecidas seguem recusadas.
        foreach (var palavra in new[] { "fotografia", "noivado", "anos", "dominio", "senhasegura", "eusoufeliz", "1234567890", "qwertyuiop", "flamengo" })
        {
            Assert.Contains(palavra, Fonte());
            Assert.True(SenhaComumValidador.EhComum(palavra, null), palavra);
        }

        Assert.True(SenhaComumValidador.EhComum("noivado2026", "pessoa@exemplo.com"));
        Assert.True(Fonte().Count >= 380, "A lista encolheu demais: " + Fonte().Count);
    }

    [Fact]
    public void Copia_do_frontend_e_igual_a_fonte_do_backend()
    {
        var caminho = Path.Combine(RaizDoRepositorio(), "src", "frontend", "src", "app", "core", "senha", "senhas-comuns.ts");
        Assert.True(File.Exists(caminho), "Falta a cópia do frontend. Rode: bash scripts/gerar-senhas-comuns.sh");

        var copia = File.ReadAllLines(caminho, Encoding.UTF8)
            .Select(linha => LinhaDoTs().Match(linha))
            .Where(achado => achado.Success)
            .Select(achado => achado.Groups[1].Value)
            .ToArray();

        // Mesma lista, mesma ordem: se uma linha mudar só de um lado, o teste falha e diz qual.
        var fonte = Fonte();
        var soNaFonte = fonte.Except(copia).ToArray();
        var soNaCopia = copia.Except(fonte).ToArray();
        Assert.True(
            soNaFonte.Length == 0 && soNaCopia.Length == 0,
            $"Listas diferentes. Só na fonte: [{string.Join(", ", soNaFonte)}]. Só na cópia: [{string.Join(", ", soNaCopia)}]. Rode: bash scripts/gerar-senhas-comuns.sh");
        Assert.Equal(fonte, copia);
    }
}
