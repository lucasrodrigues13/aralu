using Project.Domain.Tarefas;

namespace Project.Tests.Negocio;

/// <summary>SPEC-075 (card #90): cliente responsável exige visibilidade Cliente ou Compartilhada.</summary>
public class VisibilidadeDaClienteTests
{
    [Fact]
    public void Cliente_entre_os_responsaveis_da_tarefa_ou_de_um_item_conta()
    {
        Assert.True(VisibilidadeDaCliente.ClienteResponsavel([PapelResponsavel.Organizer, PapelResponsavel.Cliente], []));
        Assert.True(VisibilidadeDaCliente.ClienteResponsavel([PapelResponsavel.Organizer], [null, PapelResponsavel.Cliente]));
        Assert.False(VisibilidadeDaCliente.ClienteResponsavel([PapelResponsavel.Organizer, PapelResponsavel.Assistente], [null, PapelResponsavel.Organizer]));
        Assert.False(VisibilidadeDaCliente.ClienteResponsavel([], []));
    }

    [Theory]
    [InlineData(VisibilidadeTarefa.SoEu, true, true)]
    [InlineData(VisibilidadeTarefa.Cliente, true, false)]
    [InlineData(VisibilidadeTarefa.Compartilhada, true, false)]
    [InlineData(VisibilidadeTarefa.SoEu, false, false)]
    [InlineData(VisibilidadeTarefa.Cliente, false, false)]
    public void So_eu_com_cliente_responsavel_e_erro(VisibilidadeTarefa visibilidade, bool cliente, bool erro)
    {
        var mensagem = VisibilidadeDaCliente.Erro(visibilidade, cliente);

        Assert.Equal(erro, mensagem is not null);
        Assert.True(mensagem is null || mensagem == "Com Cliente entre os responsáveis da tarefa ou de um item, a visibilidade precisa ser Cliente ou Compartilhada.");
    }

    [Theory]
    [InlineData(VisibilidadeTarefa.SoEu, true, VisibilidadeTarefa.Cliente)]
    [InlineData(VisibilidadeTarefa.Compartilhada, true, VisibilidadeTarefa.Compartilhada)]
    [InlineData(VisibilidadeTarefa.Cliente, true, VisibilidadeTarefa.Cliente)]
    [InlineData(VisibilidadeTarefa.SoEu, false, VisibilidadeTarefa.SoEu)]
    public void Ajustar_so_troca_so_eu_quando_a_cliente_e_responsavel(VisibilidadeTarefa antes, bool cliente, VisibilidadeTarefa depois) =>
        Assert.Equal(depois, VisibilidadeDaCliente.Ajustar(antes, cliente));
}
