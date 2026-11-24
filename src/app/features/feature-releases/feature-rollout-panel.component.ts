import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';

import {
  FeatureRelease,
  FeatureReleasePolicy,
  FeatureRolloutAction,
  FeatureRolloutDraft,
  FeatureRolloutStageDraft,
} from './feature-releases-api.service';
import { localDateTime, optionalIsoDate, parseTenantIds } from './feature-release-form';

const MINIMUM_STAGE_GAP_MS = 5 * 60_000;
const MAXIMUM_STAGES = 20;
const OPEN_STATUSES = ['draft', 'pending_approval', 'scheduled', 'rolling_out', 'paused'];

export type ReleaseAction = 'complete' | 'emergency-disable';

export type RolloutMutation =
  | { kind: 'draft'; draft: FeatureRolloutDraft; rolloutId: number | null }
  | { kind: 'transition'; rolloutId: number; action: FeatureRolloutAction; reason: string }
  | { kind: 'release'; action: ReleaseAction; reason: string };

function stageForm(policy: FeatureReleasePolicy, scheduledAt: string) {
  return new FormGroup({
    scheduledAt: new FormControl(localDateTime(scheduledAt), {
      nonNullable: true,
      validators: Validators.required,
    }),
    enabled: new FormControl(policy.enabled, { nonNullable: true }),
    percentage: new FormControl<number | null>(policy.percentage, [
      Validators.required,
      Validators.min(0),
      Validators.max(100),
    ]),
    tenants: new FormControl(policy.tenant_ids.join(', '), { nonNullable: true }),
    exclusions: new FormControl((policy.excluded_tenant_ids ?? []).join(', '), {
      nonNullable: true,
    }),
    owner: new FormControl(policy.owner ?? '', {
      nonNullable: true,
      validators: Validators.maxLength(120),
    }),
    expiry: new FormControl(localDateTime(policy.expires_at), { nonNullable: true }),
  });
}

type StageForm = ReturnType<typeof stageForm>;

@Component({
  selector: 'app-feature-rollout-panel',
  imports: [
    ActionButtonComponent,
    AlertComponent,
    DatePipe,
    EntityLinkComponent,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './feature-rollout-panel.component.html',
  styleUrl: './feature-rollout-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeatureRolloutPanelComponent {
  readonly release = input.required<FeatureRelease>();
  readonly canManage = input(false);
  readonly canApprove = input(false);
  readonly canEmergency = input(false);
  readonly actorId = input<number | null>(null);
  readonly busy = input(false);
  readonly blocked = input(false);
  readonly canPreview = input(false);
  readonly draftEditing = output<boolean>();
  readonly mutate = output<RolloutMutation>();
  readonly previewPolicy = output<FeatureReleasePolicy>();

  readonly rollout = computed(() => this.release().rollout ?? null);
  readonly open = computed(() => OPEN_STATUSES.includes(this.rollout()?.status ?? ''));
  readonly canDraft = computed(
    () =>
      this.canManage() &&
      !this.release().completed &&
      (!this.open() || this.rollout()?.status === 'draft'),
  );
  readonly fullCohort = computed(() => {
    const policy = this.release();
    return (
      policy.enabled &&
      !policy.expired &&
      !policy.deployment_override &&
      policy.percentage === 100 &&
      !policy.excluded_tenant_ids?.length
    );
  });
  readonly canComplete = computed(
    () => this.canManage() && !this.open() && !this.release().completed && this.fullCohort(),
  );
  readonly actions = computed<FeatureRolloutAction[]>(() => {
    const rollout = this.rollout();
    if (!rollout) return [];
    const independent = this.canApprove() && rollout.requested_by !== this.actorId();
    const manage = this.canManage();
    const rollback = manage || this.canApprove() ? (['rollback'] as const) : [];
    if (rollout.status === 'pending_approval') {
      return [...(independent ? (['approve'] as const) : []), ...rollback];
    }
    if (rollout.status === 'completed') return [...rollback];
    if (
      rollout.status === 'rolling_out' &&
      rollout.stages.length &&
      rollout.stages.every((stage) => stage.applied_at)
    ) {
      return [
        ...(independent && this.fullCohort() ? (['complete'] as const) : []),
        ...(manage ? (['pause'] as const) : []),
        ...rollback,
      ];
    }
    if (!manage) return rollout.status === 'rolled_back' ? [] : [...rollback];
    switch (rollout.status) {
      case 'draft':
        return ['submit', 'rollback'];
      case 'scheduled':
      case 'rolling_out': {
        return rollout.next_stage_at && Date.parse(rollout.next_stage_at) <= Date.now()
          ? ['advance', 'pause', 'rollback']
          : ['pause', 'rollback'];
      }
      case 'paused':
        return ['resume', 'rollback'];
      default:
        return [];
    }
  });
  readonly mayOperate = computed(
    () => this.actions().length > 0 || this.canComplete() || this.canEmergency(),
  );
  readonly maxStages = MAXIMUM_STAGES;
  readonly editing = signal(false);
  readonly validation = signal('');
  readonly stages = new FormArray<StageForm>([]);
  readonly form = new FormGroup({
    stages: this.stages,
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
  });
  readonly actionReason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(500)],
  });
  private readonly releaseRevision = computed(
    () => `${this.release().key}:${this.release().revision}`,
  );

  constructor() {
    effect(() => {
      this.releaseRevision();
      untracked(() => {
        this.closeDraft();
        this.actionReason.reset();
      });
    });
  }

  editDraft(): void {
    if (!this.canDraft() || this.blocked() || this.busy()) return;
    const rollout = this.rollout();
    this.stages.clear();
    if (rollout?.status === 'draft') {
      rollout.stages.forEach((stage) =>
        this.stages.push(stageForm(stage.policy, stage.scheduled_at)),
      );
      this.form.controls.reason.reset(rollout.reason);
    } else {
      this.addStage();
      this.form.controls.reason.reset();
    }
    this.validation.set('');
    this.editing.set(true);
    this.draftEditing.emit(true);
  }

  closeDraft(): void {
    if (!this.editing()) return;
    this.editing.set(false);
    this.validation.set('');
    this.draftEditing.emit(false);
  }

  addStage(): void {
    if (this.busy() || this.stages.length >= MAXIMUM_STAGES) return;
    const previous = this.stages.at(this.stages.length - 1);
    const previousTime = previous?.controls.scheduledAt.value;
    const previousMillis = previousTime ? Date.parse(previousTime) : NaN;
    const scheduledAt = new Date(
      (Number.isFinite(previousMillis) ? previousMillis : Date.now()) + MINIMUM_STAGE_GAP_MS,
    ).toISOString();
    this.stages.push(
      stageForm(
        previous ? (this.stagePolicy(previous) ?? this.release()) : this.release(),
        scheduledAt,
      ),
    );
  }

  removeStage(index: number): void {
    if (!this.busy() && this.stages.length > 1) this.stages.removeAt(index);
  }

  saveDraft(): void {
    if (!this.editing() || this.busy() || this.blocked() || !this.canDraft()) return;
    const reason = this.form.controls.reason.value.trim();
    const stages: FeatureRolloutStageDraft[] = [];
    let previousTime = -Infinity;

    for (const group of this.stages.controls) {
      const scheduledAt = optionalIsoDate(group.controls.scheduledAt.value);
      const policy = this.stagePolicy(group);
      if (!scheduledAt || !policy || group.invalid) {
        this.validation.set('featureReleases.rollout.invalidStage');
        return;
      }
      const time = Date.parse(scheduledAt);
      if (time - previousTime < MINIMUM_STAGE_GAP_MS) {
        this.validation.set('featureReleases.rollout.stageGap');
        return;
      }
      if (
        policy.enabled &&
        (!policy.owner || !policy.expires_at || Date.parse(policy.expires_at) <= time)
      ) {
        this.validation.set('featureReleases.rollout.stageExpiry');
        return;
      }
      stages.push({ ...policy, scheduled_at: scheduledAt });
      previousTime = time;
    }
    if (!reason || this.form.controls.reason.invalid || stages.length === 0) {
      this.validation.set('featureReleases.rollout.reasonRequired');
      return;
    }
    this.validation.set('');
    const rollout = this.rollout();
    this.mutate.emit({
      kind: 'draft',
      rolloutId: rollout?.status === 'draft' ? rollout.id : null,
      draft: { reason, stages },
    });
  }

  transition(action: FeatureRolloutAction): void {
    const rollout = this.rollout();
    if (rollout && this.actions().includes(action)) {
      this.emitAction({ kind: 'transition', rolloutId: rollout.id, action });
    }
  }

  releaseAction(action: ReleaseAction): void {
    if (action === 'complete' ? this.canComplete() : this.canEmergency()) {
      this.emitAction({ kind: 'release', action });
    }
  }

  previewDraftStage(stage: StageForm): void {
    const policy = this.stagePolicy(stage);
    if (policy) {
      this.validation.set('');
      this.previewPolicy.emit(policy);
    } else {
      this.validation.set('featureReleases.rollout.invalidStage');
    }
  }

  private emitAction(
    action:
      | Omit<Extract<RolloutMutation, { kind: 'transition' }>, 'reason'>
      | Omit<Extract<RolloutMutation, { kind: 'release' }>, 'reason'>,
  ): void {
    if (this.editing() || this.blocked() || this.busy()) return;
    const reason = this.actionReason.value.trim();
    if (!reason || this.actionReason.invalid) {
      this.validation.set('featureReleases.rollout.reasonRequired');
      return;
    }
    this.validation.set('');
    this.mutate.emit({ ...action, reason });
  }

  private stagePolicy(group: StageForm): FeatureReleasePolicy | null {
    const values = group.getRawValue();
    const tenants = parseTenantIds(values.tenants);
    const exclusions = parseTenantIds(values.exclusions);
    const expiry = optionalIsoDate(values.expiry);
    if (
      !tenants ||
      !exclusions ||
      tenants.length > 1000 ||
      exclusions.length > 1000 ||
      tenants.some((id) => exclusions.includes(id)) ||
      expiry === undefined ||
      values.percentage === null ||
      !Number.isInteger(values.percentage) ||
      values.percentage < 0 ||
      values.percentage > 100
    ) {
      return null;
    }
    return {
      enabled: values.enabled,
      percentage: values.percentage,
      tenant_ids: tenants,
      excluded_tenant_ids: exclusions,
      owner: values.owner.trim() || null,
      expires_at: expiry,
    };
  }
}
