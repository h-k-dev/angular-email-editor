import { Component, Injector, computed, inject, input, output } from '@angular/core';

// Angular Material
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';

import { MenuTrigger } from '@angular/aria/menu';
import { TranslatePipe } from '@ngx-translate/core';

import { ComposeWindows } from '../../../../../core/email/compose-windows';
import { BLANK } from '../../../../../core/email/envelope';
import { EmailTemplate } from '../../../../../core/email/templates';
import { I18n } from '../../../../../core/translations/i18n';
import { htmlExcerpt } from '../../../../../core/utils/html-excerpt';
import { Avatar } from '../../../common/avatar/avatar';
import { Badge } from '../../../common/badge/badge';
import { EmailThumbnail } from '../../../common/email-thumbnail/email-thumbnail';
import { GridSeen } from '../../../common/virtual-grid/virtual-grid';
import { openTemplateDesigner } from '../template-designer/open-template-designer';
import { ToolbarMenu, ToolbarMenuItem } from '../../../common/toolbar-menu/toolbar-menu';

/** A template as the gallery shows it, worked out once per language. */
export interface TemplateCardModel {
  readonly id: string;
  readonly template: EmailTemplate;
  /** The set it is from, in words — the card's "channel". */
  readonly set: string;
  /** Its distinct merge tags, counted. */
  readonly mergeTags: number;
  /** Its dialect, in words — its category tag, the badge on the thumbnail. */
  readonly dialect: string;
}

/**
 * How a template is laid out:
 *
 * - `card` — the thumbnail over its name: a gallery browsed by the picture;
 * - `row` — the thumbnail beside its name, one template to a line: a search's
 *   results, picked by what they are called, YouTube's.
 */
export type TemplateCardLayout = 'card' | 'row';

/**
 * A row's thumbnail, px across: a narrow card's. The one number for the
 * thumbnail's box (`--template-card-row-thumb`, set by the gallery for its
 * skeletons too) and for the drawing in it — in a row the grid's column is the
 * whole line, not the thumbnail, so the drawing cannot take its width from it.
 */
export const TEMPLATE_ROW_THUMBNAIL_WIDTH = 320;

type TemplateAction = 'design' | 'use' | 'copy';

/**
 * A template in the gallery, YouTube's video card: the thumbnail (its top,
 * drawn once the card is looked at — `*gridSeen`), with its dialect over the
 * corner as a video's length is; under it the template's avatar, the name, the
 * set and what it holds; ⋮ at the end. The whole card is the press: the
 * template opened in the designer (the ⋮ also writes a new message on it). The wash a press lands on is the
 * grid's (`virtual-grid`), in the template's colour — the gallery's `tint`.
 *
 * As a search result it lies down ({@link layout} `row`): the same parts, the
 * thumbnail at the line's start and the words beside it, with room to be read —
 * and under them how the email opens, two lines fading out.
 */
@Component({
  selector: 'article[template-card]',
  imports: [
    TranslatePipe,
    Avatar,
    Badge,
    MatIconButton,
    MatIcon,
    MenuTrigger,
    ToolbarMenu,
    EmailThumbnail,
    GridSeen,
  ],
  templateUrl: './template-card.html',
  styleUrl: './template-card.scss',
  host: {
    '[attr.data-layout]': 'layout()',
  },
})
export class TemplateCard {
  readonly #windows = inject(ComposeWindows);
  readonly #snackBar = inject(MatSnackBar);
  readonly #i18n = inject(I18n);
  readonly #injector = inject(Injector);

  readonly card = input.required<TemplateCardModel>();

  /** The thumbnail over the name, or beside it. */
  readonly layout = input<TemplateCardLayout>('card');

  /** The thumbnail's own width where the grid's column is not it: in a row. */
  protected readonly thumbnailWidth = computed(() =>
    this.layout() === 'row' ? TEMPLATE_ROW_THUMBNAIL_WIDTH : null,
  );

  /**
   * How the email opens, in plain words — a row's preview, YouTube's description
   * under a result. Read from the body only where it is shown: a card has no room
   * for it, and a gallery of cards parses nothing.
   */
  protected readonly preview = computed(() =>
    this.layout() === 'row' ? htmlExcerpt(this.card().template.html) : '',
  );

  /** The template was saved in the designer — as stored now. */
  readonly changed = output<EmailTemplate>();

  /** "1 merge tag", "8 merge tags", "No merge tags". */
  protected readonly mergeTagsKey = computed(() => {
    const count = this.card().mergeTags;
    return count === 0
      ? 'templates.noMergeTags'
      : count === 1
        ? 'templates.mergeTag'
        : 'templates.mergeTags';
  });

  protected readonly moreItems = computed<ToolbarMenuItem<TemplateAction>[]>(() => [
    { value: 'design', label: this.#i18n.t('templates.design'), icon: 'design_services' },
    { value: 'use', label: this.#i18n.t('templates.use'), icon: 'edit' },
    { value: 'copy', label: this.#i18n.t('templates.copy'), icon: 'content_copy' },
  ]);

  protected act(action: TemplateAction): void {
    if (action === 'design') void this.design();
    else if (action === 'use') this.use();
    else void this.copy();
  }

  /** The template, in the designer over the whole screen. Each save comes
      out (`changed`) while it is open, so the card behind it is redrawn as
      the template is stored. */
  protected async design(): Promise<void> {
    const ref = await openTemplateDesigner(this.#injector, this.card().template);
    const saves = ref.componentInstance.saved.subscribe((template) => this.changed.emit(template));
    ref.afterClosed().subscribe(() => saves.unsubscribe());
  }

  /** A new message, written on the template: its HTML the body, and the
      original the preview draws beside the editor's reading. */
  protected use(): void {
    const { html, envelope } = this.card().template;
    this.#windows.compose({
      content: { message: { ...BLANK, ...envelope, html, original: html }, images: [] },
    });
  }

  protected async copy(): Promise<void> {
    await navigator.clipboard?.writeText(this.card().template.html);
    this.#snackBar.open(this.#i18n.t('templates.copied'), undefined, { duration: 3000 });
  }
}
