import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '../../shared/icones';
import { EMAIL_SUPORTE, MAILTO_SUPORTE } from '../../core/suporte';
import { GRUPOS_MANUAL, rotaDaSecao } from '../../shared/ajuda/manual-conteudo';
import { SECOES_MANUAL, ehSecaoManual, type SecaoManual } from '../../shared/ajuda/secoes-manual';

interface PassoHistoria {
  quando: string;
  titulo: string;
  texto: string;
  telas: SecaoManual[];
  /** Capítulos da história completa, com os prints de cada passo. */
  capitulos: { ancora: string; rotulo: string }[];
}

/**
 * Manual de Uso › Comece por aqui: a Aralu de ponta a ponta, contada pela história da Helena e do casamento de Beatriz e
 * Gustavo (a mesma do manual completo, toda fictícia). Cada passo leva às páginas das telas usadas nele.
 * `?secao=<id>` (link antigo da ajuda) leva direto à página da tela; valor fora da lista é ignorado.
 */
@Component({
  selector: 'app-manual-inicio',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatIconModule],
  template: `
    <mat-card class="cardWithShadow">
      <mat-card-content>
        <div class="manual-conteudo">
          <h2 class="manual-titulo">A Aralu de ponta a ponta, numa história</h2>
          <p>
            Helena Duarte é cerimonialista e dona do Ateliê Flor de Lis Cerimonial. Em novembro de 2026 ela começa a usar a Aralu e,
            seis meses depois, entrega o casamento de Beatriz Monteiro e Gustavo Ramos. Todos os nomes, datas e valores são fictícios.
          </p>
          <p>
            Leia os 12 passos na ordem para entender o caminho inteiro. Em cada passo, os links abrem a página da tela usada, com o que
            ela é, para que serve, como usar e como não usar.
          </p>
          <div class="acoes-publicas justify-start!">
            <a mat-flat-button routerLink="/ajuda/historia"><mat-icon aria-hidden="true">auto_stories</mat-icon> Ler a história completa, com os prints</a>
          </div>
        </div>
      </mat-card-content>
    </mat-card>

    <mat-card class="cardWithShadow">
      <div class="p-6">
        <mat-card-title role="heading" aria-level="2" class="mb-0">Os 12 passos</mat-card-title>
        <mat-card-subtitle>Do primeiro acesso ao pós-evento.</mat-card-subtitle>
      </div>
      <mat-card-content class="border-t border-border">
        <ol class="manual-passos">
          @for (passo of passos; track passo.titulo; let i = $index) {
            <li>
              <span class="manual-passo-numero" aria-hidden="true">{{ i + 1 }}</span>
              <div class="min-w-0">
                <h3 class="manual-passo-titulo">{{ passo.titulo }}</h3>
                <p class="text-sm text-muted m-0">{{ passo.quando }}</p>
                <p class="mt-2 mb-2">{{ passo.texto }}</p>
                <p class="text-sm m-0">
                  <b>Telas deste passo:</b>
                  @for (tela of passo.telas; track tela; let ultima = $last) {
                    <a class="link-nome" [routerLink]="rota(tela)">{{ nome(tela) }}</a>{{ ultima ? '' : ' · ' }}
                  }
                </p>
                <p class="text-sm m-0">
                  <b>Passo a passo com prints:</b>
                  @for (capitulo of passo.capitulos; track capitulo.ancora; let ultimo = $last) {
                    <a class="link-nome neutro underline" routerLink="/ajuda/historia" [queryParams]="{ capitulo: capitulo.ancora }">{{ capitulo.rotulo }}</a>{{ ultimo ? '' : ' · ' }}
                  }
                </p>
              </div>
            </li>
          }
        </ol>
      </mat-card-content>
    </mat-card>

    <mat-card class="cardWithShadow">
      <div class="p-6">
        <mat-card-title role="heading" aria-level="2" class="mb-0">Consultar por área</mat-card-title>
        <mat-card-subtitle>Cada área do menu tem uma página com as telas dela.</mat-card-subtitle>
      </div>
      <mat-card-content class="border-t border-border">
        <ul class="manual-lista">
          @for (grupo of grupos; track grupo.id) {
            <li>
              <a class="link-nome" [routerLink]="['/ajuda', grupo.id]">{{ grupo.titulo }}</a>
              <span class="block text-sm text-muted">{{ grupo.telas.length }} {{ grupo.telas.length === 1 ? 'tela' : 'telas' }}</span>
            </li>
          }
        </ul>
        <p class="text-sm text-muted mt-4 mb-0">
          Em cada tela da Aralu, o botão de ajuda no topo abre a página dela numa janela, sem perder o que você estava preenchendo.
          Dúvidas? Escreva para <a class="text-primary underline" [href]="mailto">{{ email }}</a>.
        </p>
      </mat-card-content>
    </mat-card>
  `,
})
export class ManualInicioPage {
  protected readonly grupos = GRUPOS_MANUAL;
  protected readonly email = EMAIL_SUPORTE;
  protected readonly mailto = MAILTO_SUPORTE;

  protected readonly passos: PassoHistoria[] = [
    {
      quando: '24/11/2026',
      titulo: 'Helena cria a conta e preenche o perfil',
      texto:
        'Ela cria a conta com o e-mail do Ateliê, confirma o e-mail e começa o teste de 14 dias. No Perfil, preenche os dados da empresa, a logo e a chave Pix, que vão aparecer nas propostas, nos contratos e nas cobranças.',
      telas: ['tela-acesso', 'tela-hoje', 'tela-perfil'],
      capitulos: [
        { ancora: 'cap-01', rotulo: 'capítulo 1' },
        { ancora: 'cap-02', rotulo: 'capítulo 2' },
      ],
    },
    {
      quando: '24/11/2026',
      titulo: 'Ela deixa a casa pronta: o que vende, com quem trabalha e os modelos',
      texto:
        'Helena cadastra os pacotes que vende ("Assessoria completa", R$ 18.000,00), o texto da proposta e o do contrato. Depois cadastra os serviços e os fornecedores de confiança e monta o modelo "Casamento completo", com 5 serviços e 7 tarefas.',
      telas: ['tela-modelos-servicos', 'tela-modelo-orcamento', 'tela-modelos-contrato', 'tela-fornecedores', 'tela-modelos-evento'],
      capitulos: [
        { ancora: 'cap-03', rotulo: 'capítulo 3' },
        { ancora: 'cap-04', rotulo: 'capítulo 4' },
        { ancora: 'cap-05', rotulo: 'capítulo 5' },
      ],
    },
    {
      quando: '24/11/2026',
      titulo: 'Beatriz pede um orçamento pelo formulário',
      texto:
        'Helena põe o link do formulário na bio do Instagram. Beatriz preenche pelo celular e vira um cartão em "Contato inicial", no quadro de Oportunidades, sem a Helena digitar nada.',
      telas: ['tela-publica-lead', 'tela-oportunidades'],
      capitulos: [
        { ancora: 'cap-06', rotulo: 'capítulo 6' },
        { ancora: 'cap-07', rotulo: 'capítulo 7' },
      ],
    },
    {
      quando: '25 a 27/11/2026',
      titulo: 'A primeira conversa e o retorno marcado',
      texto:
        'Helena completa a oportunidade com os dados do casamento (15/05/2027), aplica o briefing "Primeira conversa" na ligação e marca o retorno para 25/11, às 10:00. No dia, o retorno aparece na Hoje. As ligações e a reunião ficam em Tarefas do Funil.',
      telas: ['tela-oportunidade-cadastro', 'tela-modelos-briefing', 'tela-tarefas-funil', 'tela-hoje'],
      capitulos: [
        { ancora: 'cap-08', rotulo: 'capítulo 8' },
        { ancora: 'cap-09', rotulo: 'capítulo 9' },
      ],
    },
    {
      quando: 'Fim de novembro de 2026',
      titulo: 'A proposta vai por link e o casal aceita no celular',
      texto:
        'Helena monta o orçamento de R$ 18.000,00, com entrada de R$ 5.400,00 em 10/12/2026 e 5 parcelas de R$ 2.520,00, e manda o link com validade de 30 dias. Beatriz abre, toca em "Aceitar" e preenche os dados para o contrato. Larissa, outra interessada, acha o valor alto, e Helena descarta a oportunidade com o motivo "Preço".',
      telas: ['tela-orcamentos-funil', 'tela-publica-proposta', 'tela-propostas'],
      capitulos: [
        { ancora: 'cap-10', rotulo: 'capítulo 10' },
        { ancora: 'cap-11', rotulo: 'capítulo 11' },
      ],
    },
    {
      quando: 'Fim de novembro de 2026',
      titulo: 'O contrato sai pronto e Beatriz vira cliente',
      texto:
        'Com a proposta aceita, o contrato é gerado pelo modelo, com nome, CPF, valor e parcelas no lugar das tags. Helena salva em PDF, manda pelo WhatsApp e, quando volta assinado, marca como assinado. Beatriz passa a existir em Clientes.',
      telas: ['tela-contratos-funil', 'tela-clientes'],
      capitulos: [
        { ancora: 'cap-12', rotulo: 'capítulo 12' },
        { ancora: 'cap-13', rotulo: 'capítulo 13' },
      ],
    },
    {
      quando: '10/12/2026',
      titulo: 'Helena recebe a entrada',
      texto:
        'No vencimento, Helena toca em "Cobrar" na Gestão Financeira: o WhatsApp abre com o texto e a chave Pix. Quando o Pix cai, ela registra R$ 5.400,00 em "Recebi" e o saldo do contrato vai para R$ 12.600,00.',
      telas: ['tela-gestao-financeira'],
      capitulos: [{ ancora: 'cap-14', rotulo: 'capítulo 14' }],
    },
    {
      quando: 'Dezembro de 2026',
      titulo: 'Nasce o evento, com o modelo aplicado',
      texto:
        'Da oportunidade contratada, "Criar evento" já traz a data e os locais. Helena aplica o modelo "Casamento completo" e chegam 5 serviços e 7 tarefas, com os prazos contados a partir de 15/05/2027. Ela cria "Escolher vestido da noiva", com os três ateliês na checklist e, no fim da semana, manda à Beatriz o relatório de tarefas.',
      telas: ['tela-eventos', 'tela-evento-cadastro', 'tela-evento-aplicar-modelo', 'tela-evento-resumo', 'tela-tarefa-cadastro', 'tela-tarefas', 'tela-agenda', 'tela-relatorios-tarefas'],
      capitulos: [
        { ancora: 'cap-15', rotulo: 'capítulo 15' },
        { ancora: 'cap-16', rotulo: 'capítulo 16' },
      ],
    },
    {
      quando: 'Dezembro de 2026 em diante',
      titulo: 'Fornecedores contratados, pagos e com contrato guardado',
      texto:
        'Depois da degustação, Helena contrata o Buffet Sabor & Arte por R$ 42.000,00 e a Foto Luz por R$ 9.800,00. No Financeiro do evento, parcela o buffet em entrada de R$ 12.600,00 e 4 parcelas de R$ 7.350,00, marca a entrada como paga e anexa o comprovante. Os contratos ficam na aba Contratos.',
      telas: ['tela-evento-fornecedores', 'tela-evento-financeiro', 'tela-evento-contratos'],
      capitulos: [
        { ancora: 'cap-17', rotulo: 'capítulo 17' },
        { ancora: 'cap-18', rotulo: 'capítulo 18' },
        { ancora: 'cap-19', rotulo: 'capítulo 19' },
      ],
    },
    {
      quando: 'Até 15/04/2027',
      titulo: 'A cliente acompanha e os convidados confirmam',
      texto:
        'Helena gera o link do cliente e libera o financeiro e os convidados para a Beatriz, que cadastra os "Tios do Gustavo". Cada convite recebe um link: a Família Monteiro confirma Ricardo e Cláudia, avisa que o Lucas não vai e recebe o QR code de entrada.',
      telas: ['tela-evento-link-cliente', 'tela-publica-cliente', 'tela-evento-convidados', 'tela-publica-rsvp', 'tela-modelos-mensagens'],
      capitulos: [
        { ancora: 'cap-20', rotulo: 'capítulo 20' },
        { ancora: 'cap-21', rotulo: 'capítulo 21' },
      ],
    },
    {
      quando: '15/05/2027',
      titulo: 'O dia do evento: a portaria no celular',
      texto:
        'Pedro Ramos, padrinho, entra na equipe de apoio só com a Portaria. Na entrada do Espaço Villa Jardim, ele escaneia o QR code de cada convite e confirma quem chegou. Helena acompanha pela Lista de presença.',
      telas: ['tela-evento-equipe-apoio', 'tela-publica-equipe', 'tela-modelos-roteiro', 'tela-modelos-cronograma'],
      capitulos: [{ ancora: 'cap-22', rotulo: 'capítulo 22' }],
    },
    {
      quando: 'Depois de 15/05/2027',
      titulo: 'Depois da festa: fechar as contas e aprender com o evento',
      texto:
        'Helena confere as últimas parcelas, conclui o evento e o salva como "Casamento completo v2", com o que aprendeu. No Relatório do funil, o ano fecha com 1 negócio fechado (R$ 18.000,00) e 1 perdido por preço. A Família Monteiro, que marcou no convite que pretende fazer um evento, aparece em Oportunidades de RSVP.',
      telas: ['tela-evento-resumo', 'tela-modelos-evento', 'tela-relatorios-funil', 'tela-leads-rsvp'],
      capitulos: [{ ancora: 'cap-23', rotulo: 'capítulo 23' }],
    },
  ];

  constructor() {
    const secao = inject(ActivatedRoute).snapshot.queryParamMap.get('secao');
    if (ehSecaoManual(secao)) {
      void inject(Router).navigate(rotaDaSecao(secao), { replaceUrl: true });
    }
  }

  protected rota(id: SecaoManual): string[] {
    return rotaDaSecao(id);
  }

  protected nome(id: SecaoManual): string {
    return SECOES_MANUAL[id].replace(/^Função: /, '');
  }
}
