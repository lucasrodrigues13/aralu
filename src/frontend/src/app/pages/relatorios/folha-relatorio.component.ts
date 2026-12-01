import { Component, computed, ElementRef, inject, input } from '@angular/core';
import type { RelatorioTarefas, TarefaDoRelatorio } from '../../core/relatorios.client';
import { abrirJanelaDeImpressao } from '../contratos/folha-contrato';
import {
  dataBr,
  dataDaConclusao,
  OpcoesRelatorio,
  percentual,
  rotuloPeriodo,
  situacaoDaTarefa,
  tituloComCliente,
  tituloConcluidas,
} from './relatorio-tarefas';

/**
 * Cores da folha impressa: é papel, sempre claro, nos dois temas. Ficam aqui (e não nos tokens do tema) porque a janela
 * de impressão não carrega o CSS do app. Valores da paleta da marca (docs/marca/regras-de-design.md §4).
 */
const PALETA_DA_FOLHA = `
  --folha-papel: #FFFFFF; --folha-tinta: #132328; --folha-apoio: #515D61; --folha-marca: #0F4D5C;
  --folha-linha: #C2BDB5; --folha-ceu: #DDF1F7; --folha-areia: #ECE4D5;
  --folha-sucesso-fundo: #ECF9EF; --folha-sucesso: #03572A; --folha-erro-fundo: #FFF0EE; --folha-erro: #8E1818;
  --folha-info-fundo: #EDF6FF; --folha-info: #194685;`;

/** Um só CSS para a prévia na tela e para a janela de impressão (o PDF sai igual ao que se vê). */
export const ESTILOS_FOLHA = `
.folha-relatorio { ${PALETA_DA_FOLHA}
  background: var(--folha-papel); color: var(--folha-tinta); font-family: 'Red Hat Text Variable', 'Red Hat Text', Arial, sans-serif;
  font-size: 14px; line-height: 1.5; padding: 32px; border-radius: 8px; max-width: 820px; margin: 0 auto; }
.folha-relatorio * { box-sizing: border-box; }
.folha-relatorio h2, .folha-relatorio h3, .folha-relatorio p, .folha-relatorio ul, .folha-relatorio dl, .folha-relatorio dd { margin: 0; padding: 0; }
.rel-cabecalho { border-bottom: 1px solid var(--folha-linha); padding-bottom: 16px; margin-bottom: 20px; }
.rel-assessoria { color: var(--folha-marca); font-weight: 700; font-size: 13px; letter-spacing: .04em; text-transform: uppercase; }
.rel-titulo { font-size: 22px; font-weight: 700; margin-top: 4px !important; }
.rel-evento { font-size: 16px; font-weight: 600; margin-top: 2px !important; }
.rel-meta { color: var(--folha-apoio); font-size: 13px; margin-top: 2px !important; }
.rel-resumo { background: var(--folha-ceu); border-radius: 8px; padding: 16px; margin-bottom: 24px; }
.rel-barra { height: 10px; border-radius: 5px; background: var(--folha-papel); overflow: hidden; }
.rel-barra span { display: block; height: 100%; background: var(--folha-marca); border-radius: 5px; }
.rel-progresso { font-weight: 600; margin-top: 8px !important; }
.rel-numeros { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-top: 12px !important; }
.rel-numeros div { background: var(--folha-papel); border-radius: 6px; padding: 8px 10px; }
.rel-numeros dt { color: var(--folha-apoio); font-size: 12px; }
.rel-numeros dd { font-size: 20px; font-weight: 700; color: var(--folha-marca); }
.rel-bloco { margin-bottom: 20px; break-inside: avoid-page; }
.rel-bloco h3 { font-size: 15px; font-weight: 700; color: var(--folha-marca); margin-bottom: 6px !important; }
.rel-bloco h3 small { color: var(--folha-apoio); font-weight: 500; font-size: 13px; }
.rel-destaque { border-left: 4px solid var(--folha-marca); background: var(--folha-areia); border-radius: 0 8px 8px 0; padding: 12px 16px; }
.rel-lista { list-style: none; }
.rel-item { padding: 8px 0; border-top: 1px solid var(--folha-linha); break-inside: avoid; }
.rel-item:first-child { border-top: 0; }
.rel-item-linha { display: flex; gap: 8px; align-items: baseline; justify-content: space-between; }
.rel-item-titulo { font-weight: 600; }
.rel-item-meta { color: var(--folha-apoio); font-size: 12.5px; }
.rel-item-desc { font-size: 13px; margin-top: 2px !important; white-space: pre-line; }
.rel-selo { flex: none; font-size: 11.5px; font-weight: 600; padding: 1px 8px; border-radius: 10px; background: var(--folha-info-fundo); color: var(--folha-info); }
.rel-selo-feita { background: var(--folha-sucesso-fundo); color: var(--folha-sucesso); }
.rel-selo-atraso { background: var(--folha-erro-fundo); color: var(--folha-erro); }
.rel-vazio { color: var(--folha-apoio); font-style: italic; }
.rel-rodape { border-top: 1px solid var(--folha-linha); padding-top: 12px; margin-top: 8px !important; color: var(--folha-apoio); font-size: 12px; }
@media (max-width: 599px) {
  .folha-relatorio { padding: 20px 16px; }
  .rel-numeros { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media print {
  .folha-relatorio { padding: 0; max-width: none; border-radius: 0; }
  .rel-resumo, .rel-destaque, .rel-selo, .rel-barra span, .rel-numeros div { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

interface Bloco {
  titulo: string;
  itens: TarefaDoRelatorio[];
  destaque?: boolean;
  comSituacao?: boolean;
}

/**
 * A folha do relatório de tarefas (SPEC-082 §6.2): cabeçalho, resumo com progresso e os blocos. É a prévia na tela e
 * o conteúdo do PDF: `imprimir()` copia o HTML já desenhado (o Angular já escapou os textos) para a janela de impressão.
 */
@Component({
  selector: 'app-folha-relatorio',
  template: `
    <article class="folha-relatorio" aria-label="Prévia do relatório">
      <header class="rel-cabecalho">
        @if (relatorio().assessoria; as assessoria) { <p class="rel-assessoria">{{ assessoria }}</p> }
        <h2 class="rel-titulo">{{ relatorio().publico === 'Cliente' ? 'Andamento do planejamento' : 'Relatório de tarefas' }}</h2>
        <p class="rel-evento">{{ relatorio().evento?.nome ?? 'Todos os eventos em andamento' }}</p>
        @if (sobreOEvento(); as sobre) { <p class="rel-meta">{{ sobre }}</p> }
        <p class="rel-meta">{{ periodo() }} · emitido em {{ dataBr(relatorio().emitidoEm) }}{{ relatorio().publico === 'Interno' ? ' · uso interno' : '' }}</p>
      </header>

      <section class="rel-resumo" aria-label="Resumo">
        <div class="rel-barra" role="progressbar" aria-label="Tarefas concluídas" [attr.aria-valuenow]="percentual()" aria-valuemin="0" aria-valuemax="100">
          <span [style.width.%]="percentual()"></span>
        </div>
        <p class="rel-progresso">{{ relatorio().resumo.concluidas }} de {{ relatorio().resumo.total }} tarefas concluídas ({{ percentual() }}%)</p>
        <dl class="rel-numeros">
          <div><dt>{{ relatorio().inicio ? 'Concluídas no período' : 'Concluídas' }}</dt><dd>{{ relatorio().resumo.concluidasNoPeriodo }}</dd></div>
          <div><dt>{{ relatorio().inicio ? 'A fazer no período' : 'A fazer' }}</dt><dd>{{ relatorio().resumo.aFazerNoPeriodo }}</dd></div>
          <div><dt>Em atraso</dt><dd>{{ relatorio().resumo.atrasadas }}</dd></div>
          <div><dt>{{ relatorio().publico === 'Cliente' ? 'Com você' : 'Com a cliente' }}</dt><dd>{{ relatorio().resumo.comCliente }}</dd></div>
        </dl>
      </section>

      @for (bloco of blocos(); track bloco.titulo) {
        <section class="rel-bloco" [class.rel-destaque]="bloco.destaque">
          <h3>{{ bloco.titulo }} <small>({{ bloco.itens.length }})</small></h3>
          <ul class="rel-lista">
            @for (item of bloco.itens; track item.id) {
              <li class="rel-item">
                <div class="rel-item-linha">
                  <span class="rel-item-titulo">{{ item.titulo }}</span>
                  <span class="rel-selo" [class.rel-selo-feita]="item.situacao === 'Concluida'" [class.rel-selo-atraso]="item.situacao !== 'Concluida' && item.atrasada">{{ situacao(item) }}</span>
                </div>
                <p class="rel-item-meta">{{ meta(item) }}</p>
                @if (opcoes().incluirDescricao && item.descricao) { <p class="rel-item-desc">{{ item.descricao }}</p> }
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="rel-vazio">Nenhuma tarefa {{ relatorio().publico === 'Cliente' ? 'visível para a cliente ' : '' }}neste período.</p>
      }

      @if (relatorio().assessoria; as assessoria) { <p class="rel-rodape">Relatório enviado por {{ assessoria }}.</p> }
    </article>
  `,
  styles: [ESTILOS_FOLHA, ':host { display: block; }'],
})
export class FolhaRelatorioComponent {
  readonly relatorio = input.required<RelatorioTarefas>();
  readonly opcoes = input.required<OpcoesRelatorio>();
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly dataBr = dataBr;
  protected readonly situacao = situacaoDaTarefa;
  protected readonly percentual = computed(() => percentual(this.relatorio()));
  protected readonly periodo = computed(() => rotuloPeriodo(this.relatorio()));
  protected readonly todosOsEventos = computed(() => !this.relatorio().evento);

  protected readonly sobreOEvento = computed(() => {
    const evento = this.relatorio().evento;
    if (!evento) return '';
    const dias = evento.diasQueFaltam;
    const faltam = dias == null || dias < 0 ? '' : dias === 0 ? 'é hoje' : `faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
    return [evento.data ? dataBr(evento.data) : '', evento.local ?? '', faltam].filter(Boolean).join(' · ');
  });

  protected readonly blocos = computed<Bloco[]>(() => {
    const r = this.relatorio();
    const opcoes = this.opcoes();
    const blocos: Bloco[] = [
      { titulo: tituloComCliente(r), itens: r.comCliente, destaque: r.publico === 'Cliente' },
      { titulo: tituloConcluidas(r), itens: r.concluidas },
      { titulo: 'Próximos passos', itens: r.proximas },
      ...(opcoes.incluirAtrasadas ? [{ titulo: 'Em atraso', itens: r.atrasadas }] : []),
      ...(opcoes.incluirLista ? [{ titulo: 'Todas as tarefas do período', itens: r.todas, comSituacao: true }] : []),
    ];
    return blocos.filter((bloco) => bloco.itens.length > 0);
  });

  protected meta(item: TarefaDoRelatorio): string {
    const partes: string[] = [];
    if (this.todosOsEventos()) partes.push(item.evento);
    if (item.situacao === 'Concluida') {
      if (item.concluidaEm) partes.push(`concluída em ${dataDaConclusao(item.concluidaEm).slice(0, 5)}`);
    } else if (item.prazo) {
      partes.push(`até ${dataBr(item.prazo)}`);
    } else {
      partes.push('sem prazo');
    }
    if (item.responsaveis.length) partes.push(item.responsaveis.join(', '));
    if (item.checklistTotal) partes.push(`checklist ${item.checklistFeitos} de ${item.checklistTotal}`);
    if (item.prioridade === 'Alta' && item.situacao !== 'Concluida') partes.push('prioridade alta');
    return partes.join(' · ');
  }

  /** Abre a impressão do navegador com a folha (Salvar como PDF). Chamar direto do clique, por causa do pop-up. */
  imprimir(nomeArquivo: string, aoFechar?: () => void): boolean {
    const folha = this.elemento.nativeElement.querySelector('.folha-relatorio');
    if (!folha) return false;
    return abrirJanelaDeImpressao(nomeArquivo, `<style>@page { margin: 16mm; } body { margin: 0; }${ESTILOS_FOLHA}</style>`, folha.outerHTML, aoFechar);
  }
}
