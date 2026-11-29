using Microsoft.AspNetCore.Identity;
using Project.Infrastructure.Conta;

namespace Project.Tests.Conta;

public class SenhaComumValidadorTests
{
    [Theory]
    [InlineData("12345678ab")]
    [InlineData("aralu2026!")]
    [InlineData("Casamento2026")]
    [InlineData("senha123!")]
    [InlineData("PASSWORD123")]
    [InlineData("1234567890")]
    [InlineData("flamengo@2025")]
    [InlineData("cerimônial10")]
    public void Recusa_senha_comum_ou_do_dominio(string senha)
        => Assert.True(SenhaComumValidador.EhComum(senha, "pessoa@exemplo.com"));

    [Theory]
    [InlineData("maria.souza", "maria.souza@exemplo.com")]
    [InlineData("Maria.Souza@Exemplo.com", "maria.souza@exemplo.com")]
    public void Recusa_senha_igual_ao_email_ou_a_parte_local(string senha, string email)
        => Assert.True(SenhaComumValidador.EhComum(senha, email));

    [Theory]
    [InlineData("ceu-de-junho-42")]
    [InlineData("tucano azul na janela")]
    [InlineData("aralu-mesa-de-vidro")]
    public void Aceita_senha_boa(string senha)
        => Assert.False(SenhaComumValidador.EhComum(senha, "pessoa@exemplo.com"));

    [Theory]
    [InlineData("1234567890", "pessoa@exemplo.com", MotivoSenhaComum.EntreAsMaisUsadas)]
    [InlineData("password123", "pessoa@exemplo.com", MotivoSenhaComum.EntreAsMaisUsadas)]
    [InlineData("maria.souza", "maria.souza@exemplo.com", MotivoSenhaComum.IgualAoEmail)]
    [InlineData("Maria.Souza@Exemplo.com", "maria.souza@exemplo.com", MotivoSenhaComum.IgualAoEmail)]
    [InlineData("!@#$%&*()_+", "pessoa@exemplo.com", MotivoSenhaComum.SemLetras)]
    [InlineData("8429173650", "pessoa@exemplo.com", MotivoSenhaComum.SemLetras)]
    [InlineData("aralu2026!", "pessoa@exemplo.com", MotivoSenhaComum.PalavraComumComNumeros)]
    [InlineData("Casamento2026", "pessoa@exemplo.com", MotivoSenhaComum.PalavraComumComNumeros)]
    [InlineData("2026noivo!", "pessoa@exemplo.com", MotivoSenhaComum.PalavraComumComNumeros)]
    [InlineData("senha123!", "pessoa@exemplo.com", MotivoSenhaComum.PalavraComumComNumeros)]
    [InlineData("cerimônial10", "pessoa@exemplo.com", MotivoSenhaComum.PalavraComumComNumeros)]
    [InlineData("12345678ab", "pessoa@exemplo.com", MotivoSenhaComum.SequenciaDeNumeros)]
    [InlineData("98765432xy", "pessoa@exemplo.com", MotivoSenhaComum.SequenciaDeNumeros)]
    [InlineData("1111111a11", "pessoa@exemplo.com", MotivoSenhaComum.SequenciaDeNumeros)]
    public void Avaliar_devolve_o_motivo_de_cada_regra(string senha, string email, MotivoSenhaComum esperado)
    {
        Assert.Equal(esperado, SenhaComumValidador.Avaliar(senha, email));
        Assert.True(SenhaComumValidador.EhComum(senha, email));
    }

    [Theory]
    [InlineData("ceu-de-junho-42")]
    [InlineData("tucano azul na janela")]
    [InlineData("aralu-mesa-de-vidro")]
    [InlineData("minhacasaazul")]
    [InlineData("ABCDEFGHIJK1")]
    [InlineData("")]
    public void Avaliar_nao_acha_motivo_na_senha_aceita(string senha)
    {
        Assert.Null(SenhaComumValidador.Avaliar(senha, "pessoa@exemplo.com"));
        Assert.False(SenhaComumValidador.EhComum(senha, "pessoa@exemplo.com"));
    }

    [Fact]
    public void Mensagens_do_servidor_seguem_o_contrato_e_nao_repetem_a_senha_nem_a_palavra()
    {
        Assert.Equal("Essa senha está entre as mais usadas. Junte três ou mais palavras.", SenhaComumValidador.Mensagem(MotivoSenhaComum.EntreAsMaisUsadas));
        Assert.Equal("A senha não pode ser igual ao seu e-mail.", SenhaComumValidador.Mensagem(MotivoSenhaComum.IgualAoEmail));
        Assert.Equal("Use letras, não só números e símbolos.", SenhaComumValidador.Mensagem(MotivoSenhaComum.SemLetras));
        Assert.Equal("Palavras comuns ou de casamento com números em volta são fáceis de adivinhar. Junte outras palavras.", SenhaComumValidador.Mensagem(MotivoSenhaComum.PalavraComumComNumeros));
        Assert.Equal("Evite sequência de números com poucas letras, como 12345678ab.", SenhaComumValidador.Mensagem(MotivoSenhaComum.SequenciaDeNumeros));

        foreach (var motivo in Enum.GetValues<MotivoSenhaComum>())
        {
            var mensagem = SenhaComumValidador.Mensagem(motivo);
            foreach (var palavra in new[] { "aralu", "senha123", "password" })
            {
                Assert.DoesNotContain(palavra, mensagem, StringComparison.OrdinalIgnoreCase);
            }
        }
    }

    [Fact]
    public async Task Validador_do_identity_leva_a_mensagem_do_motivo_no_erro_sem_mudar_o_codigo()
    {
        var usuario = new ApplicationUser { Email = "pessoa@exemplo.com", UserName = "pessoa@exemplo.com" };

        var recusada = await new SenhaComumValidador().ValidateAsync(null!, usuario, "aralu2026!");
        var aceita = await new SenhaComumValidador().ValidateAsync(null!, usuario, "ceu-de-junho-42");

        var erro = Assert.Single(recusada.Errors);
        Assert.Equal(SenhaComumValidador.CodigoErro, erro.Code);
        Assert.Equal(SenhaComumValidador.Mensagem(MotivoSenhaComum.PalavraComumComNumeros), erro.Description);
        Assert.DoesNotContain("aralu2026", erro.Description, StringComparison.OrdinalIgnoreCase);
        Assert.True(aceita.Succeeded);
    }

    [Fact]
    public void Motivo_vem_do_codigo_do_identity_e_a_mensagem_segue_a_ordem_das_regras()
    {
        var curta = new IdentityError { Code = nameof(IdentityErrorDescriber.PasswordTooShort) };
        var minuscula = new IdentityError { Code = nameof(IdentityErrorDescriber.PasswordRequiresLower) };
        var comum = new IdentityError { Code = SenhaComumValidador.CodigoErro, Description = SenhaComumValidador.Mensagem(MotivoSenhaComum.SemLetras) };

        Assert.Equal(MotivoSenha.Curta, MotivoSenha.De([curta, comum]));
        Assert.Equal(MotivoSenha.Comum, MotivoSenha.De([comum, minuscula]));
        Assert.Equal(MotivoSenha.Regras, MotivoSenha.De([minuscula]));

        // Ordem R1, R3, R2 (SPEC-076 §5.5).
        Assert.Equal("Use pelo menos 10 caracteres.", MotivoSenha.Mensagem([minuscula, comum, curta]));
        Assert.Equal("Use letras, não só números e símbolos.", MotivoSenha.Mensagem([minuscula, comum]));
        Assert.Equal("Use pelo menos uma letra minúscula.", MotivoSenha.Mensagem([minuscula]));
        Assert.Equal("A senha não atende às regras.", MotivoSenha.Mensagem([new IdentityError { Code = "Outro" }]));
        // O texto de um erro com outro código nunca vai para a resposta.
        Assert.Equal("A senha não atende às regras.", MotivoSenha.Mensagem([new IdentityError { Code = "Outro", Description = "minha-senha-secreta" }]));
    }
}
