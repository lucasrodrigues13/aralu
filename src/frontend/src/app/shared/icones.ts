import { AfterViewChecked, Directive, ElementRef, NgModule, inject } from '@angular/core';
import { MatIconModule as MatIconModuleDoMaterial } from '@angular/material/icon';

/**
 * Ícones da marca: Phosphor Icons 2.1 (docs/marca/regras-de-design.md, 6), servidos do próprio app.
 *
 * As telas continuam escrevendo `<mat-icon>nome</mat-icon>` com o nome antigo do Material; este mapa diz qual ícone do
 * Phosphor aparece. Nome fora do mapa mostra um círculo e avisa no console em desenvolvimento; o teste `icones.spec.ts`
 * falha se uma tela usar um nome que não está aqui.
 */
export const ICONES_PHOSPHOR: Readonly<Record<string, string>> = {
  account_balance_wallet: 'wallet',
  add: 'plus',
  add_circle_outline: 'plus-circle',
  admin_panel_settings: 'shield-check',
  analytics: 'chart-bar',
  apartment: 'buildings',
  arrow_back: 'arrow-left',
  arrow_downward: 'arrow-down',
  arrow_forward: 'arrow-right',
  arrow_upward: 'arrow-up',
  assignment: 'clipboard-text',
  attach_file: 'paperclip',
  auto_awesome: 'star',
  auto_stories: 'book-open-text',
  badge: 'identification-badge',
  block: 'prohibit',
  business_center: 'briefcase',
  cake: 'cake',
  calculate: 'calculator',
  calendar_month: 'calendar-dots',
  campaign: 'megaphone',
  cancel: 'x-circle',
  card_giftcard: 'gift',
  category: 'shapes',
  celebration: 'calendar-blank',
  chat: 'chat-circle',
  chat_bubble: 'chat-teardrop',
  check: 'check',
  check_circle: 'check-circle',
  checklist: 'list-checks',
  chevron_left: 'caret-left',
  chevron_right: 'caret-right',
  close: 'x',
  computer: 'desktop',
  content_copy: 'copy',
  content_paste: 'clipboard',
  credit_card: 'credit-card',
  dark_mode: 'moon',
  date_range: 'calendar',
  delete: 'trash',
  delete_sweep: 'trash-simple',
  description: 'file-text',
  download: 'download-simple',
  drafts: 'envelope-open',
  drag_indicator: 'dots-six-vertical',
  draw: 'signature',
  edit: 'pencil-simple',
  edit_calendar: 'calendar-plus',
  edit_note: 'note-pencil',
  error: 'warning-circle',
  error_outline: 'warning-circle',
  event: 'calendar-blank',
  event_available: 'calendar-check',
  event_busy: 'calendar-x',
  expand_less: 'caret-up',
  expand_more: 'caret-down',
  fact_check: 'clipboard-text',
  favorite: 'heart',
  filter_alt_off: 'funnel-x',
  filter_list: 'funnel-simple',
  flag: 'flag',
  format_bold: 'text-b',
  format_list_bulleted: 'list-bullets',
  format_list_numbered: 'list-numbers',
  forum: 'chats',
  forward_to_inbox: 'paper-plane-tilt',
  gavel: 'gavel',
  group: 'users',
  groups: 'users-three',
  handshake: 'handshake',
  help: 'question',
  help_outline: 'question',
  hide_image: 'image-broken',
  home: 'house',
  hourglass_empty: 'hourglass',
  how_to_reg: 'user-check',
  image: 'image',
  info: 'info',
  left_panel_close: 'sidebar-simple',
  left_panel_open: 'sidebar-simple',
  library_add: 'stack-plus',
  light_mode: 'sun',
  link: 'link',
  link_off: 'link-break',
  lock: 'lock',
  logout: 'sign-out',
  mail: 'envelope-simple',
  manage_accounts: 'user-gear',
  mark_email_read: 'envelope-open',
  mark_email_unread: 'envelope',
  menu: 'list',
  menu_book: 'book-open',
  more_horiz: 'dots-three',
  more_vert: 'dots-three-vertical',
  music_note: 'music-note',
  open_in_full: 'arrows-out',
  open_in_new: 'arrow-square-out',
  pan_tool: 'hand',
  payments: 'money',
  person: 'user',
  person_add: 'user-plus',
  person_add_alt: 'user-plus',
  person_off: 'user-minus',
  phone: 'phone',
  photo_library: 'images',
  picture_as_pdf: 'file-pdf',
  place: 'map-pin',
  playlist_add: 'list-plus',
  qr_code_2: 'qr-code',
  qr_code_scanner: 'scan',
  queue_music: 'playlist',
  quiz: 'question',
  radio_button_unchecked: 'circle',
  receipt_long: 'receipt',
  request_quote: 'invoice',
  rsvp: 'envelope-simple-open',
  save_as: 'floppy-disk',
  schedule: 'clock',
  school: 'graduation-cap',
  search: 'magnifying-glass',
  sell: 'tag',
  send: 'paper-plane-tilt',
  smartphone: 'device-mobile',
  sms: 'chat-text',
  storefront: 'storefront',
  support_agent: 'headset',
  swap_horiz: 'arrows-left-right',
  swap_vert: 'arrows-down-up',
  task_alt: 'check-circle',
  thumb_down: 'thumbs-down',
  thumb_up: 'thumbs-up',
  today: 'calendar-dot',
  trending_up: 'trend-up',
  undo: 'arrow-counter-clockwise',
  unfold_less: 'arrows-in-line-vertical',
  unfold_more: 'arrows-out-line-vertical',
  upload: 'upload-simple',
  upload_file: 'file-arrow-up',
  verified: 'seal-check',
  view_column: 'columns',
  view_timeline: 'timer',
  visibility: 'eye',
  visibility_off: 'eye-slash',
  warning: 'warning',
};

/** Ícone mostrado quando o nome não está no mapa. */
export const ICONE_PADRAO = 'circle';

/**
 * Troca o nome escrito dentro do `<mat-icon>` pelo ícone do Phosphor: guarda o nome, esvazia o texto e põe as classes
 * `ph ph-<ícone>`. A conferência roda depois de cada atualização da tela, então acompanha o nome que muda
 * (`{{ item.icone }}`): o Angular escreve o nome novo no mesmo nó de texto e a diretiva troca de novo.
 */
@Directive({ selector: 'mat-icon' })
export class IconePhosphor implements AfterViewChecked {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private classeAtual = '';

  ngAfterViewChecked(): void {
    // Texto vazio é o caso comum (ícone já trocado): sai sem mexer no DOM.
    const nome = this.elemento.firstChild ? (this.elemento.textContent ?? '').trim() : '';
    if (!nome) {
      return;
    }
    const icone = ICONES_PHOSPHOR[nome];
    if (!icone && typeof ngDevMode !== 'undefined' && ngDevMode) {
      console.warn(`Ícone sem equivalente no Phosphor: "${nome}". Inclua em shared/icones.ts.`);
    }
    const classe = `ph-${icone ?? ICONE_PADRAO}`;
    if (this.classeAtual && this.classeAtual !== classe) {
      this.elemento.classList.remove(this.classeAtual);
    }
    this.elemento.classList.add('ph', classe);
    this.classeAtual = classe;
    this.elemento.setAttribute('data-icone', nome);
    // Esvazia os nós de texto sem removê-los: o Angular continua escrevendo neles quando o nome muda.
    this.elemento.childNodes.forEach((no) => {
      if (no.nodeType === Node.TEXT_NODE && no.nodeValue) {
        no.nodeValue = '';
      }
    });
  }
}

/** Entra no lugar do `MatIconModule` do Material em todas as telas: o mesmo `<mat-icon>`, com o ícone do Phosphor. */
@NgModule({
  imports: [MatIconModuleDoMaterial, IconePhosphor],
  exports: [MatIconModuleDoMaterial, IconePhosphor],
})
export class MatIconModule {}
