import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatCardModule, TranslatePipe],
  // Placeholder only (plan Phase 12 owns the real widgets): the breadcrumb
  // header above is rendered globally by app-page-header (Tagus blank-page),
  // and the content below ports the ecommerce-stats card skeleton without any
  // invented KPI values or labels — the muted line is the existing
  // `page.dashboard.placeholder` copy.
  template: `
    <div class="row">
      @for (card of statCards; track card.icon) {
        <div class="col-md-4">
          <mat-card class="single-stats-box tagus-card mb-25">
            <div class="d-flex justify-content-space-between align-items-center">
              <div class="title">
                <span class="d-block gray-color">{{
                  'page.dashboard.placeholder' | translate
                }}</span>
              </div>
              <div class="icon">
                <i [class]="card.icon" aria-hidden="true"></i>
              </div>
            </div>
          </mat-card>
        </div>
      }
    </div>
  `,
  styles: `
    /* Ported from Tagus dashboard/ecommerce/ecommerce-stats/
       ecommerce-stats.component.scss, trimmed to the placeholder skeleton: the
       icon tile and its hover remain, the KPI h3 and trend line are dropped
       because inventing values or labels is out of bounds. */
    .single-stats-box {
      .icon {
        background: rgba(85, 112, 241, 0.12);
        transition: var(--transition);
        color: var(--heraBlueColor);
        border-radius: 10px;
        text-align: center;
        position: relative;
        font-size: 35px;
        height: 60px;
        width: 60px;

        i {
          left: 0;
          right: 0;
          top: 50%;
          line-height: 1;
          margin-top: 1px;
          position: absolute;
          transform: translateY(-50%);
        }
      }

      &:hover {
        .icon {
          color: var(--whiteColor);
          background-color: var(--heraBlueColor);
        }
      }
    }

    @media (max-width: 767px) {
      .single-stats-box {
        .icon {
          border-radius: 5px;
          font-size: 30px;
          height: 58px;
          width: 58px;
        }
      }
    }

    @media (min-width: 768px) and (max-width: 991px) {
      .single-stats-box {
        .icon {
          font-size: 30px;
          height: 55px;
          width: 55px;
        }
      }
    }
  `,
})
export class DashboardComponent {
  /** Neutral dashboard glyphs — none of them claims a metric. */
  protected readonly statCards: readonly { icon: string }[] = [
    { icon: 'ri-dashboard-2-line' },
    { icon: 'ri-bar-chart-grouped-line' },
    { icon: 'ri-pie-chart-line' },
  ];
}
