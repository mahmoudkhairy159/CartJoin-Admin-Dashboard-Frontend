import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import {
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { DiscoveryStatus } from '@domain/enums/discovery-status';
import {
  DiscoveryApiService,
  DiscoveryReviewQueue,
  DiscoveryStoreReview,
  DiscoveryOfferReview,
} from './discovery-api.service';
type Selection =
  { kind: 'store'; row: DiscoveryStoreReview } | { kind: 'offer'; row: DiscoveryOfferReview };
@Component({
  selector: 'app-discovery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LoadingBlockComponent,
    FormsModule,
    PaginatorComponent,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    EntityLinkComponent,
  ],
  templateUrl: './discovery.component.html',
  styleUrl: './discovery.component.scss',
})
export class DiscoveryComponent {
  private readonly api = inject(DiscoveryApiService);
  private readonly destroy = inject(DestroyRef);
  readonly i18n = inject(I18nService);
  readonly queue = signal<DiscoveryReviewQueue | null>(null);
  readonly queuePage = computed(() => {
    const page = this.queue();
    return page ? { items: page.offers, pagination: page.pagination } : null;
  });
  readonly selected = signal<Selection | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly saved = signal(false);
  approved = true;
  notes = '';
  verified = false;
  constructor() {
    this.load();
  }
  t(en: string, ar: string) {
    return this.i18n.language() === 'ar' ? ar : en;
  }
  name(value: Record<string, string>) {
    return value[this.i18n.language()] ?? value['en'] ?? value['ar'] ?? this.t('Store', 'متجر');
  }
  status(value: DiscoveryStatus) {
    return value === DiscoveryStatus.PENDING
      ? this.t('Awaiting review', 'بانتظار المراجعة')
      : value === DiscoveryStatus.APPROVED
        ? this.t('Approved; eligibility checked separately', 'معتمد؛ تُفحص الأهلية بصورة مستقلة')
        : this.t('Rejected', 'مرفوض');
  }
  choose(kind: 'store', row: DiscoveryStoreReview): void;
  choose(kind: 'offer', row: DiscoveryOfferReview): void;
  choose(kind: 'store' | 'offer', row: DiscoveryStoreReview | DiscoveryOfferReview) {
    this.selected.set({ kind, row } as Selection);
    this.notes = '';
    this.verified = false;
    this.approved = true;
    this.saved.set(false);
    this.error.set('');
  }
  load(page = 1, perPage = this.queue()?.pagination.per_page) {
    this.loading.set(true);
    this.error.set('');
    this.api
      .queue(page, perPage)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          this.queue.set(r ?? null);
          this.loading.set(false);
        },
        error: (e) => {
          this.fail(e);
          this.loading.set(false);
        },
      });
  }
  submit() {
    const selected = this.selected();
    if (
      !selected ||
      this.busy() ||
      this.notes.trim().length < 10 ||
      (this.approved && !this.verified)
    )
      return;
    this.busy.set(true);
    this.error.set('');
    const input = {
      approved: this.approved,
      revision: selected.row.revision,
      notes: this.notes.trim(),
    };
    const request =
      selected.kind === 'store'
        ? this.api.reviewStore(selected.row.tenant_id, input)
        : this.api.reviewOffer(selected.row.tenant_id, selected.row.product_id, {
            ...input,
            source_hash: selected.row.source_hash ?? '',
          });
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: () => {
        this.busy.set(false);
        this.selected.set(null);
        this.saved.set(true);
        this.load(this.queue()?.pagination.current_page ?? 1);
      },
      error: (e) => this.fail(e),
    });
  }
  private fail(error: ApiError) {
    this.busy.set(false);
    this.error.set(
      error.statusCode === 409
        ? this.t(
            'The store request or offer changed. Refresh and review the current version before deciding.',
            'تغير طلب المتجر أو العرض. حدّث وراجع الإصدار الحالي قبل القرار.',
          )
        : Object.values(error.errors ?? {})
            .flat()
            .join(' ') ||
            this.t(
              'Unable to finish. Check your review permission and retry.',
              'تعذر الإكمال. تحقق من صلاحية المراجعة وأعد المحاولة.',
            ),
    );
  }
}
