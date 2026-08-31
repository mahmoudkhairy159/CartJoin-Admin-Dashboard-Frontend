import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { FlashSale } from '@domain/models/flash-sale.model';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { flashSaleStatusLabels } from '../flash-sale-list-view';
@Component({ selector: 'app-flash-sale-detail', standalone: true, changeDetection: ChangeDetectionStrategy.OnPush, imports: [DatePipe, RouterLink, TranslatePipe, MatCardModule, ActionButtonComponent, ErrorStateComponent, HasPermissionDirective, LoadingBlockComponent, NotFoundStateComponent, StatusChipComponent], templateUrl: './flash-sale-detail.component.html', styleUrl: './flash-sale-detail.component.scss' })
export class FlashSaleDetailComponent { private readonly api = inject(FlashSalesApiService); private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly destroyRef = inject(DestroyRef); private readonly i18n = inject(I18nService); readonly permissionsMap = FLASH_SALE_PERMISSIONS; readonly status = signal<PageStatus>('loading'); readonly errorMessage = signal('errors.generic'); readonly sale = signal<FlashSale | null>(null); readonly statusLabels = translatedComputed(() => flashSaleStatusLabels(this.i18n)); constructor(){this.reload();} reload(): void { const id=numericRouteId(this.route.snapshot.paramMap.get('id')); if(id===null){this.status.set('not-found');return;} this.status.set('loading'); this.api.show(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:(sale)=>{if(!sale){this.status.set('not-found');return;} this.sale.set(sale); this.status.set('ready');}, error:(error:ApiError)=>{if(error.statusCode===404){this.status.set('not-found');return;} this.errorMessage.set(error.message||'errors.generic'); this.status.set('error');}})} backToList(): void { void this.router.navigate(['/flash-sales']); } editLink(row: FlashSale): (string | number)[] { return ['/flash-sales', row.id, 'edit']; } tenantLabel(row: FlashSale): string { return row.tenant?.name ?? row.tenant?.code ?? `#${row.tenant_id}`; } }
