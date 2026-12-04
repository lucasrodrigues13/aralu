import { BreakpointObserver } from '@angular/cdk/layout';
import { AfterViewInit, Component, computed, DestroyRef, ElementRef, inject, OnDestroy, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '../shared/icones';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { AuthService, Modulo, permissoesDaArea } from '../core/auth.service';
import { AssistentesClient } from '../core/assistentes.client';
import { ContaClient } from '../core/conta.client';
import { MAILTO_SUPORTE } from '../core/suporte';
import { AssinaturaClient, SituacaoAssinatura } from '../core/assinatura.client';
import { NegocioClient } from '../core/negocio.client';
import { TemaService } from '../core/tema.service';
import { TabelasEmCartoes } from '../core/tabelas-em-cartoes';
import { TituloTela } from '../core/titulo-tela';
import { NovoEventoDialog } from '../pages/eventos/novo-evento.dialog';
import { TIPOS_DE_MODELO } from '../pages/modelos/tipos-de-modelo';
import { secaoDaRota } from '../shared/ajuda/ajuda-por-tela';
import { GRUPOS_MANUAL } from '../shared/ajuda/manual-conteudo';
import { BotaoAjuda } from '../shared/ajuda/botao-ajuda';
import type { SecaoManual } from '../shared/ajuda/secoes-manual';
import { BuscaGlobalDialog, DadosBuscaGlobal } from '../shared/busca-global.dialog';
import { DIALOG, DIALOG_LARGO } from '../shared/dialog';
import { Marca } from '../shared/marca';
import { gravarPreferenciaMenu, lerPreferenciaMenu, menuRecolhido, PreferenciaMenu } from './menu-recolhido';
import { MatTooltipModule } from '@angular/material/tooltip';

interface ItemMenu {
  rotulo: string;
  icone: string;
  rota?: string;
  emBreve?: boolean;
  /** Só a dona vê (Perfil, Contratos da conta, Assistentes). */
  soDona?: boolean;
  /** Módulo do grupo (SPEC-062 §9): some do menu sem a permissão de ver. */
  modulo?: Modulo;
  /**
   * Marca o item só nestes endereços (a própria rota exata ou o começo de outro), no lugar da comparação por prefixo do
   * routerLinkActive. Para rota que é prefixo de irmãs: /admin não pode acender em /admin/planos (card #125).
   */
  ativoEm?: string[];
  /** Fica fora do menu, mas vale para o caminho da barra de topo (tipos de modelo, card #138). */
  oculto?: boolean;
}

interface GrupoMenu {
  rotulo: string;
  itens: ItemMenu[];
}

const CHAVE_GRUPOS_FECHADOS = 'aralu.menu.gruposFechados';

function lerGruposFechados(): ReadonlySet<string> {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_GRUPOS_FECHADOS) ?? '[]');
    return new Set(Array.isArray(bruto) ? bruto.filter((r): r is string => typeof r === 'string') : []);
  } catch {
    return new Set();
  }
}

function telaEstreita(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(max-width: 959px)').matches;
}

function semQuery(url: string): string {
  return url.split(/[?#]/)[0];
}

/**
 * Casca autenticada no layout "full" do TailwindAdmin: mat-sidenav `sidebarNav` com `sidebar-list`,
 * mat-toolbar `topbar` e `pageWrapper` (docs/design-system.md, seção 4).
 */
@Component({
  selector: 'app-casca',
  // Ctrl+K (ou Cmd+K) abre a busca global de qualquer tela.
  host: { class: 'block h-full', '(document:keydown.control.k)': 'abrirBusca($event)', '(document:keydown.meta.k)': 'abrirBusca($event)' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatSidenavModule, MatListModule, MatToolbarModule, MatMenuModule, MatButtonModule, MatIconModule, Marca, MatTooltipModule, BotaoAjuda],
  template: `
    <a class="pular-conteudo" href="" (click)="pularParaConteudo($event)">Pular para o conteúdo</a>
    <mat-sidenav-container class="mainWrapper" autosize>
      <mat-sidenav
        class="sidebarNav"
        [class.recolhido]="recolhido()"
        [mode]="estreito() ? 'over' : 'side'"
        [opened]="!estreito() || menuAberto()"
        (closedStart)="menuAberto.set(false)"
      >
        <div class="flex flex-col h-full">
          <div class="cabecalho-menu flex items-center justify-between" [class.cabecalho-recolhido]="recolhido()">
            <div class="branding">
              <a routerLink="/hoje" (click)="fecharMenu()" aria-label="aralu, ir para Hoje" class="inline-flex">
                <!-- Recolhido, o símbolo (a "a" com brilho, no próprio quadrado creme) no lugar da assinatura (SPEC-077 D3). -->
                @if (recolhido()) {
                  <app-marca [icone]="true" [altura]="32" />
                } @else {
                  <app-marca [altura]="36" />
                }
              </a>
            </div>
            @if (estreito()) {
              <button mat-icon-button type="button" class="mr-3" (click)="fecharMenu()" aria-label="Fechar menu" matTooltip="Fechar menu">
                <mat-icon>close</mat-icon>
              </button>
            } @else {
              <!-- O mesmo botão nos dois modos: o foco fica nele depois do clique (SPEC-077 D2). -->
              <button
                mat-icon-button
                type="button"
                class="botao-recolher mr-3"
                aria-controls="menu-principal"
                [attr.aria-expanded]="!recolhido()"
                [attr.aria-label]="recolhido() ? 'Expandir menu' : 'Recolher menu'"
                [matTooltip]="recolhido() ? 'Expandir menu' : 'Recolher menu'"
                matTooltipPosition="right"
                (click)="alternarRecolhido()"
              >
                <mat-icon>{{ recolhido() ? 'left_panel_open' : 'left_panel_close' }}</mat-icon>
              </button>
            }
          </div>
          <div class="flex-1 overflow-y-auto">
            <mat-nav-list id="menu-principal" class="sidebar-list" aria-label="Menu principal">
              @for (grupo of gruposDoMenu(); track grupo.rotulo) {
                <!-- Recolhido, o título do grupo vira um divisor e todos os itens aparecem, mesmo de grupo fechado (o estado dos grupos volta ao expandir). -->
                @if (recolhido()) {
                  <div class="divisor-grupo" role="separator"></div>
                } @else {
                  <button
                    type="button"
                    class="nav-caption flex w-full items-center justify-between border-0 cursor-pointer text-left"
                    [attr.aria-expanded]="!grupoFechado(grupo.rotulo)"
                    (click)="alternarGrupo(grupo.rotulo)"
                  >
                    <span class="rotulo-grupo">{{ grupo.rotulo }}</span>
                    <mat-icon class="seta-grupo shrink-0" [class.fechado]="grupoFechado(grupo.rotulo)">expand_less</mat-icon>
                  </button>
                }
                @for (item of grupoFechado(grupo.rotulo) && !recolhido() ? [] : grupo.itens; track item.rotulo) {
                  @if (item.rota && !item.emBreve) {
                    <a
                      mat-list-item
                      class="menu-list-item"
                      animate.enter="item-grupo-entra"
                      animate.leave="item-grupo-sai"
                      [routerLink]="item.rota"
                      [routerLinkActive]="item.ativoEm ? [] : 'activeMenu'"
                      [class.activeMenu]="item.ativoEm ? ativoEm(item.ativoEm) : false"
                      [attr.title]="recolhido() ? null : item.rotulo"
                      [matTooltip]="recolhido() ? item.rotulo : ''"
                      matTooltipPosition="right"
                      (click)="fecharMenu()"
                    >
                      <mat-icon matListItemIcon>{{ item.icone }}</mat-icon>
                      <!-- Recolhido, o rótulo fica só para o leitor de tela (nome acessível do item). -->
                      <span class="hide-menu" [class.sr-only]="recolhido()">{{ item.rotulo }}</span>
                    </a>
                  } @else {
                    <mat-list-item
                      class="menu-list-item disabled"
                      animate.enter="item-grupo-entra"
                      animate.leave="item-grupo-sai"
                      [attr.title]="recolhido() ? null : 'Em breve'"
                      [matTooltip]="recolhido() ? item.rotulo + ' · em breve' : ''"
                      matTooltipPosition="right"
                      aria-disabled="true"
                    >
                      <mat-icon matListItemIcon>{{ item.icone }}</mat-icon>
                      <span class="hide-menu" [class.sr-only]="recolhido()">{{ item.rotulo }}</span>
                    </mat-list-item>
                  }
                }
              }
            </mat-nav-list>
          </div>
          @if (recolhido()) {
            <!-- Recolhido, só as iniciais ou a foto; o nome vai no tooltip e Sair fica no menu da conta da barra de topo. -->
            <div class="flex justify-center py-4" aria-hidden="true">
              @if (fotoUrl()) {
                <img [src]="fotoUrl()" alt="" class="rounded-full size-10 shrink-0 object-cover" [matTooltip]="nomeDisplay() || auth.email()" matTooltipPosition="right" />
              } @else {
                <span class="rounded-full bg-primary text-white size-10 shrink-0 flex items-center justify-center text-sm font-semibold" [matTooltip]="nomeDisplay() || auth.email()" matTooltipPosition="right">
                  {{ iniciais() }}
                </span>
              }
            </div>
          } @else {
          <div class="p-6">
            <div class="bg-light-primary flex items-center gap-3 rounded p-4">
              @if (fotoUrl()) {
                <img [src]="fotoUrl()" alt="Foto do perfil" class="rounded-full size-10 shrink-0 object-cover" />
              } @else {
                <span class="rounded-full bg-primary text-white size-10 shrink-0 flex items-center justify-center text-sm font-semibold">
                  {{ iniciais() }}
                </span>
              }
              <div class="min-w-0 flex-1">
                <span class="block text-xs text-muted">{{ empresa() ? 'Assistente de ' + empresa() : 'Conectado como' }}</span>
                <span class="block text-sm font-semibold truncate" [title]="nomeDisplay() || auth.email()">{{ nomeDisplay() || auth.email() }}</span>
              </div>
              <button mat-icon-button type="button" (click)="sair()" aria-label="Sair de todos os dispositivos" matTooltip="Sair (encerra a sessão em todos os dispositivos)">
                <mat-icon>logout</mat-icon>
              </button>
            </div>
          </div>
          }
        </div>
      </mat-sidenav>

      <mat-sidenav-content class="contentWrapper">
        <mat-toolbar class="topbar gap-2">
          @if (estreito()) {
            <button mat-icon-button type="button" (click)="menuAberto.set(true)" aria-label="Abrir menu" matTooltip="Abrir menu" class="flex justify-center">
              <mat-icon>menu</mat-icon>
            </button>
          }
          <!-- Onde a pessoa está: grupo ou tela-mãe e o título da tela, que é o h1 (WCAG 1.3.1, 2.4.6). -->
          <div class="caminho-tela">
            @if (caminhoPai(); as pai) {
              <span class="caminho-pai">{{ pai }}</span>
              <mat-icon class="caminho-seta" aria-hidden="true">chevron_right</mat-icon>
            }
            <h1 #tituloTela class="titulo-tela" tabindex="-1">{{ tela.detalhe() || tela.titulo() }}</h1>
          </div>
          @if (auth.ehAdmin() && auth.contaSelecionada(); as atual) {
            <span class="text-xs text-muted truncate">Operando a conta {{ atual.email }}</span>
          }
          <button mat-icon-button type="button" class="flex justify-center" aria-label="Busca geral (Ctrl+K)" matTooltip="Busca geral (Ctrl+K)" aria-keyshortcuts="Control+K" (click)="abrirBusca()">
            <mat-icon>search</mat-icon>
          </button>
          @if (secaoAjuda(); as secao) {
            <app-botao-ajuda [secao]="secao" />
          }
          <button
            mat-icon-button
            type="button"
            class="flex justify-center"
            (click)="tema.alternar()"
            [attr.aria-label]="tema.escuro() ? 'Usar modo claro' : 'Usar modo escuro'"
            [matTooltip]="tema.escuro() ? 'Usar modo claro' : 'Usar modo escuro'"
          >
            <mat-icon>{{ tema.escuro() ? 'light_mode' : 'dark_mode' }}</mat-icon>
          </button>
          <button
            mat-icon-button
            type="button"
            [matMenuTriggerFor]="perfilMenu"
            aria-label="Menu da conta"
            matTooltip="Menu da conta"
            class="flex! items-center justify-center"
          >
            @if (fotoUrl()) {
              <img [src]="fotoUrl()" alt="Foto do perfil" class="rounded-full size-9 object-cover" />
            } @else {
              <span class="rounded-full bg-light-primary text-primary size-9 flex items-center justify-center text-xs font-semibold">
                {{ iniciais() }}
              </span>
            }
          </button>
          <mat-menu #perfilMenu="matMenu" class="cardWithShadow">
            <div class="px-4 py-3">
              <span class="block text-xs text-muted">Conectado como</span>
              <span class="block text-sm font-semibold">{{ nomeDisplay() || auth.email() }}</span>
            </div>
            @if (!auth.ehAssistente()) {
              <a mat-menu-item routerLink="/perfil"><mat-icon>apartment</mat-icon>Perfil da assessoria</a>
            }
            <a mat-menu-item routerLink="/conta"><mat-icon>manage_accounts</mat-icon>Minha conta</a>
            <a mat-menu-item [href]="mailtoSuporte"><mat-icon>mail</mat-icon>Falar com o suporte</a>
            <button mat-menu-item type="button" (click)="sair()" matTooltip="Encerra a sessão em todos os dispositivos"><mat-icon>logout</mat-icon>Sair de todos os dispositivos</button>
          </mat-menu>
        </mat-toolbar>

        @if (trial(); as t) {
          <div class="flex items-center justify-center gap-3 px-4 py-2 bg-light-warning text-warning text-sm" role="status">
            <span>Faltam {{ t.diasRestantesTrial }} {{ t.diasRestantesTrial === 1 ? 'dia' : 'dias' }} do seu teste</span>
            @if (!auth.ehAssistente()) {
              <a mat-flat-button routerLink="/configuracoes/assinatura">Assinar</a>
            }
          </div>
        }
        <main #conteudo id="conteudo" class="pageWrapper" tabindex="-1">
          <router-outlet />
        </main>
      </mat-sidenav-content>
    </mat-sidenav-container>

    <nav class="barra-inferior" aria-label="Navegação rápida">
      <a routerLink="/hoje" routerLinkActive="ativo"><mat-icon>home</mat-icon>Hoje</a>
      <a routerLink="/eventos" routerLinkActive="ativo"><mat-icon>celebration</mat-icon>Eventos</a>
      <button type="button" class="novo" (click)="novoEvento()" aria-label="Novo evento"><mat-icon>add</mat-icon></button>
      @if (auth.podeVerFinanceiro()) {
        <a routerLink="/gestao-financeira" routerLinkActive="ativo"><mat-icon>payments</mat-icon>Financeiro</a>
      }
      <button type="button" (click)="menuAberto.set(true)" aria-label="Mais opções"><mat-icon>menu</mat-icon>Mais</button>
    </nav>
  `,
})
export class CascaComponent implements AfterViewInit, OnDestroy {
  private readonly tabelas = inject(TabelasEmCartoes);

  ngAfterViewInit(): void {
    // No celular cada linha de tabela vira um cartão; aqui as células ganham o nome da coluna (card #139).
    this.tabelas.observar(this.conteudo().nativeElement);
  }

  protected readonly mailtoSuporte = MAILTO_SUPORTE;
  protected readonly auth = inject(AuthService);
  protected readonly tema = inject(TemaService);
  protected readonly tela = inject(TituloTela);
  private readonly conteudo = viewChild.required<ElementRef<HTMLElement>>('conteudo');
  private readonly tituloTela = viewChild.required<ElementRef<HTMLElement>>('tituloTela');
  private readonly conta = inject(ContaClient);
  private readonly assistentes = inject(AssistentesClient);
  private readonly negocio = inject(NegocioClient);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  protected readonly estreito = signal(telaEstreita());
  /** De 960 a 1279 px o menu começa recolhido; de 1280 px em diante, expandido (SPEC-077 §5.3). */
  private readonly abaixoDe1280 = signal(typeof matchMedia === 'function' && matchMedia('(max-width: 1279px)').matches);
  /** Escolha da pessoa (Recolher/Expandir), lembrada só neste navegador. Vale mais que a largura da janela. */
  private readonly preferencia = signal<PreferenciaMenu>(lerPreferenciaMenu());
  protected readonly recolhido = computed(() => menuRecolhido({ estreito: this.estreito(), abaixoDe1280: this.abaixoDe1280(), preferencia: this.preferencia() }));
  protected readonly menuAberto = signal(false);
  /** Seção do manual da tela atual (SPEC-081): vem do padrão da rota, nunca da URL. Sem seção, sem (?). */
  protected readonly secaoAjuda = signal<SecaoManual | null>(null);
  /** Endereço atual sem query nem hash, para os itens com `ativoEm`. */
  private readonly urlAtual = signal('');

  protected readonly empresa = signal('');
  /** Barra de trial (SPEC-062 §13): só durante o teste, com os dias que faltam. */
  protected readonly trial = signal<SituacaoAssinatura | null>(null);
  private readonly assinatura = inject(AssinaturaClient);
  protected readonly nomeDisplay = signal('');
  protected readonly fotoUrl = signal<string | null>(null);
  private fotoLocal: string | null = null;

  /** Grupos recolhidos; lembrados só neste navegador (localStorage), sem backend. */
  private readonly gruposFechados = signal<ReadonlySet<string>>(lerGruposFechados());

  protected grupoFechado(rotulo: string): boolean {
    return this.gruposFechados().has(rotulo);
  }

  protected alternarGrupo(rotulo: string): void {
    const proximo = new Set(this.gruposFechados());
    if (!proximo.delete(rotulo)) {
      proximo.add(rotulo);
    }
    this.gruposFechados.set(proximo);
    try {
      localStorage.setItem(CHAVE_GRUPOS_FECHADOS, JSON.stringify([...proximo]));
    } catch {
      // Armazenamento indisponível: o estado vale só nesta sessão.
    }
  }

  private readonly todosOsGrupos: GrupoMenu[] = [
    {
      rotulo: 'Principal',
      itens: [
        { rotulo: 'Hoje', icone: 'home', rota: '/hoje' },
        { rotulo: 'Gestão Financeira', icone: 'account_balance_wallet', rota: '/gestao-financeira', modulo: 'Financeiro' },
      ],
    },
    {
      rotulo: 'Gestão de Eventos',
      itens: [
        { rotulo: 'Eventos', icone: 'celebration', rota: '/eventos', modulo: 'Eventos' },
        { rotulo: 'Tarefas', icone: 'checklist', rota: '/tarefas', modulo: 'Tarefas' },
        { rotulo: 'Clientes', icone: 'group', rota: '/clientes', modulo: 'Clientes' },
        { rotulo: 'Serviços e Fornecedores', icone: 'storefront', rota: '/fornecedores', modulo: 'Fornecedores' },
      ],
    },
    {
      rotulo: 'Agenda',
      itens: [{ rotulo: 'Minha Agenda', icone: 'calendar_month', rota: '/agenda', modulo: 'Agenda' }],
    },
    {
      rotulo: 'Funil de Vendas',
      itens: [
        { rotulo: 'Oportunidades', icone: 'trending_up', rota: '/oportunidades', modulo: 'Funil' },
        { rotulo: 'Oportunidades de RSVP', icone: 'rsvp', rota: '/leads-rsvp', modulo: 'Funil' },
        { rotulo: 'Contratos', icone: 'description', rota: '/contratos-funil', modulo: 'OrcamentosContratos' },
        { rotulo: 'Orçamentos', icone: 'request_quote', rota: '/orcamentos-funil', modulo: 'OrcamentosContratos' },
        { rotulo: 'Tarefas do Funil', icone: 'fact_check', rota: '/tarefas-funil', modulo: 'Funil' },
      ],
    },
    {
      // SPEC-082 P1: um grupo só para relatórios, um item por assunto.
      rotulo: 'Relatórios',
      itens: [
        { rotulo: 'Relatório de tarefas', icone: 'task_alt', rota: '/relatorios/tarefas', modulo: 'Tarefas' },
        { rotulo: 'Relatório do funil', icone: 'analytics', rota: '/relatorios/funil', modulo: 'Funil' },
      ],
    },
    {
      // Um item só no menu (card #138): a tela Modelos leva a cada tipo. Os tipos ficam aqui ocultos, para a barra de
      // topo mostrar "Modelos › Modelos de Evento" e para o item acender dentro de qualquer um deles.
      rotulo: 'Modelos',
      itens: [
        { rotulo: 'Modelos', icone: 'content_copy', rota: '/modelos', ativoEm: ['/modelos', ...TIPOS_DE_MODELO.flatMap((tipo) => [tipo.rota, tipo.rota + '/'])] },
        ...TIPOS_DE_MODELO.map((tipo) => ({ rotulo: tipo.rotulo, icone: tipo.icone, rota: tipo.rota, soDona: tipo.soDona, modulo: tipo.modulo, oculto: true })),
      ],
    },
    {
      rotulo: 'Configurações',
      itens: [
        { rotulo: 'Perfil', icone: 'apartment', rota: '/perfil', soDona: true },
        { rotulo: 'Assinatura', icone: 'credit_card', rota: '/configuracoes/assinatura', soDona: true },
        { rotulo: 'Propostas', icone: 'request_quote', rota: '/configuracoes/propostas', soDona: true },
        { rotulo: 'Assistentes', icone: 'support_agent', rota: '/configuracoes/equipe', soDona: true },
        { rotulo: 'Grupos de acesso', icone: 'admin_panel_settings', rota: '/configuracoes/grupos', soDona: true },
      ],
    },
    {
      // Manual de Uso: a história de ponta a ponta e uma página por área; cada tela é uma subpágina da área.
      rotulo: 'Manual de Uso',
      itens: [
        { rotulo: 'Comece por aqui', icone: 'auto_stories', rota: '/ajuda', ativoEm: ['/ajuda', '/ajuda/historia'] },
        ...GRUPOS_MANUAL.map((grupo) => ({ rotulo: grupo.menu, icone: 'menu_book', rota: `/ajuda/${grupo.id}` })),
      ],
    },
  ];

  /** Menu conforme as permissões: a assistente só vê o que a SPEC-032 §8 libera. */
  protected readonly grupos = computed(() => {
    this.auth.permissoes();
    const admin = this.auth.ehAdmin();
    const grupoAdmin: GrupoMenu = {
      rotulo: 'Administração',
      itens: [
        // O detalhe da conta abre a partir do Início Admin e fica marcado nele.
        { rotulo: 'Início Admin', icone: 'admin_panel_settings', rota: '/admin', ativoEm: ['/admin', '/admin/contas/'] },
        { rotulo: 'Planos', icone: 'sell', rota: '/admin/planos' },
        { rotulo: 'Convites', icone: 'card_giftcard', rota: '/admin/convites' },
        { rotulo: 'Modelos globais', icone: 'auto_awesome', rota: '/admin/modelos-globais' },
      ],
    };
    // Admin sem conta escolhida só tem o Início Admin; com conta escolhida vê o menu inteiro dela.
    if (admin && !this.auth.contaSelecionada()) {
      return [grupoAdmin];
    }

    return [...(admin ? [grupoAdmin] : []), ...this.todosOsGrupos]
      .map((grupo) => ({
        ...grupo,
        itens: grupo.itens.filter(
          (item) => !(item.soDona && this.auth.ehAssistente()) && !(item.modulo && !this.auth.pode(item.modulo)),
        ),
      }))
      // O atalho "Modelos" só fica se sobrou algum tipo de modelo que a pessoa pode ver.
      .map((grupo) => (grupo.rotulo !== 'Modelos' || grupo.itens.some((item) => item.oculto) ? grupo : { ...grupo, itens: [] }))
      .filter((grupo) => grupo.itens.length > 0);
  });

  /** O que aparece no menu: os grupos sem os itens ocultos. */
  protected readonly gruposDoMenu = computed(() =>
    this.grupos()
      .map((grupo) => ({ ...grupo, itens: grupo.itens.filter((item) => !item.oculto) }))
      .filter((grupo) => grupo.itens.length > 0),
  );

  /** Grupo do menu (ou a tela-mãe, numa tela de detalhe) mostrado antes do título na barra de topo. */
  protected readonly caminhoPai = computed(() => {
    const url = this.urlAtual();
    const titulo = this.tela.titulo();
    let melhor: { grupo: string; item: ItemMenu } | null = null;
    for (const grupo of this.grupos()) {
      for (const item of grupo.itens) {
        if (!item.rota || !(url === item.rota || url.startsWith(item.rota + '/'))) continue;
        if (!melhor || item.rota.length > (melhor.item.rota?.length ?? 0)) melhor = { grupo: grupo.rotulo, item };
      }
    }
    if (!melhor) return '';
    if (melhor.grupo === 'Manual de Uso') {
      // Página de uma tela (/ajuda/<área>/<tela>): mostra também a área.
      return url.split('/').length > 3 ? `Manual de Uso › ${melhor.item.rotulo}` : 'Manual de Uso';
    }
    const pai = melhor.item.rotulo === titulo && !this.tela.detalhe() ? melhor.grupo : melhor.item.rotulo;
    // Grupo e tela com o mesmo nome (Modelos › Modelos): o título já diz tudo.
    return pai === (this.tela.detalhe() || titulo) ? '' : pai;
  });

  protected pularParaConteudo(evento: Event): void {
    evento.preventDefault();
    this.conteudo().nativeElement.focus();
  }

  protected readonly iniciais = computed(() => {
    const nome = this.nomeDisplay();
    if (nome) return nome.slice(0, 2).toUpperCase();
    return (this.auth.email() ?? '').slice(0, 2).toUpperCase();
  });

  constructor() {
    if (!this.auth.ehAdmin() || !!this.auth.contaSelecionada()) {
      this.assinatura.situacao().subscribe({
        next: (situacao) => this.trial.set(situacao?.situacao === 'Trial' && situacao.liberada ? situacao : null),
        error: () => undefined,
      });
    }

    const destroyRef = inject(DestroyRef);

    this.secaoAjuda.set(secaoDaRota(this.router.routerState.snapshot.root));
    this.urlAtual.set(semQuery(this.router.url));
    this.router.events
      .pipe(
        filter((evento) => evento instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => {
        this.secaoAjuda.set(secaoDaRota(this.router.routerState.snapshot.root));
        const anterior = this.urlAtual();
        this.urlAtual.set(semQuery(this.router.url));
        // Trocou de tela: o foco vai para o título, para o leitor de tela anunciar onde a pessoa chegou.
        if (anterior && anterior !== this.urlAtual()) {
          queueMicrotask(() => this.tituloTela().nativeElement.focus({ preventScroll: true }));
        }
      });

    if (this.auth.ehAssistente()) {
      this.conta.areaUsuario().subscribe({
        next: (area) => this.auth.permissoes.set(permissoesDaArea(area)),
        error: () => undefined,
      });
      this.assistentes.minhaConta().subscribe({
        next: (minha) => {
          this.empresa.set(minha.empresa);
          this.nomeDisplay.set(minha.nome);
        },
        error: () => undefined,
      });
    } else if (!this.auth.ehAdmin() || !!this.auth.contaSelecionada()) {
      this.negocio.perfil().pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: (perfil) => {
          this.nomeDisplay.set((perfil.responsavel || perfil.nomeEmpresa || '').trim());
          if (perfil.fotoId) {
            this.negocio.baixarArquivo(perfil.fotoId).pipe(takeUntilDestroyed(destroyRef)).subscribe({
              next: (blob) => {
                if (this.fotoLocal) URL.revokeObjectURL(this.fotoLocal);
                this.fotoLocal = URL.createObjectURL(blob);
                this.fotoUrl.set(this.fotoLocal);
              },
              error: () => undefined,
            });
          }
        },
        error: () => undefined,
      });
    }

    this.breakpoints
      .observe('(max-width: 1279px)')
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((estado) => this.abaixoDe1280.set(estado.matches));

    this.breakpoints
      .observe('(max-width: 959px)')
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe((estado) => {
        this.estreito.set(estado.matches);
        if (estado.matches) {
          this.menuAberto.set(false);
        }
      });
  }

  ngOnDestroy(): void {
    this.tabelas.parar();
    if (this.fotoLocal) {
      URL.revokeObjectURL(this.fotoLocal);
    }
  }

  /** Recolher ou expandir: grava a escolha (sem armazenamento, ela vale até recarregar). */
  protected alternarRecolhido(): void {
    const proximo = !this.recolhido();
    this.preferencia.set(proximo ? 'sim' : 'nao');
    gravarPreferenciaMenu(proximo);
  }

  /** Item com `ativoEm`: endereço igual a um que não termina em "/", ou que começa por um que termina em "/". */
  protected ativoEm(enderecos: string[]): boolean {
    const url = this.urlAtual();
    return enderecos.some((endereco) => (endereco.endsWith('/') ? url.startsWith(endereco) : url === endereco));
  }

  protected fecharMenu(): void {
    if (this.estreito()) {
      this.menuAberto.set(false);
    }
  }

  /** Busca global: as telas que a pessoa vê no menu (e os tipos de modelo) mais eventos, clientes e fornecedores. */
  protected abrirBusca(evento?: Event): void {
    evento?.preventDefault();
    if (this.buscaAberta) {
      return;
    }
    const telas = this.grupos().flatMap((grupo) =>
      grupo.itens.filter((item) => !!item.rota && !item.emBreve).map((item) => ({ rotulo: item.rotulo, grupo: grupo.rotulo, icone: item.icone, rota: item.rota as string })),
    );
    this.buscaAberta = true;
    this.dialog
      .open<BuscaGlobalDialog, DadosBuscaGlobal>(BuscaGlobalDialog, { ...DIALOG, position: { top: '10vh' }, data: { telas } })
      .afterClosed()
      .subscribe(() => (this.buscaAberta = false));
  }

  private buscaAberta = false;

  protected novoEvento(): void {
    this.dialog.open(NovoEventoDialog, DIALOG_LARGO);
  }

  protected sair(): void {
    this.conta.sair().subscribe({
      next: () => this.encerrar(),
      error: () => this.encerrar(),
    });
  }

  private encerrar(): void {
    this.auth.sair();
    void this.router.navigateByUrl('/entrar');
  }
}
