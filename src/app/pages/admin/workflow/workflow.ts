import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  WorkflowMasterDto,
  WorkflowLevelDto,
  WorkflowOfficerMappingDto,
  WorkflowService,
  WorkflowStatus,
  ApproverType,
  WorkflowMasterOption
} from '../../../core/services/workflowService/workflow.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { AuthSessionService } from '../../../core/auth/auth-session.service';

@Component({
  selector: 'app-workflow',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './workflow.html',
  styleUrl: './workflow.css'
})
export class WorkflowComponent implements OnInit {
  private fb = inject(FormBuilder);
  private workflowService = inject(WorkflowService);
  private authSession = inject(AuthSessionService);
  public readonly language = inject(LanguageService);

  // Core Data Signals (Purely Dynamic, blank by default until API returns)
  workflows = signal<WorkflowMasterDto[]>([]);
  selectedWorkflow = signal<WorkflowMasterDto | null>(null);
  workflowLevels = signal<WorkflowLevelDto[]>([]);
  officerMappings = signal<WorkflowOfficerMappingDto[]>([]);

  // Master Dropdown Data
  modules = signal<WorkflowMasterOption[]>([]);
  departments = signal<WorkflowMasterOption[]>([]);
  roles = signal<WorkflowMasterOption[]>([]);
  designations = signal<WorkflowMasterOption[]>([]);
  officials = signal<WorkflowMasterOption[]>([]);

  // UI State Signals
  isLoading = signal<boolean>(false);
  isSaving = signal<boolean>(false);
  successMessage = signal<string | null>(null);
  errorMessage = signal<string | null>(null);

  // Filter Signals
  selectedModuleFilter = signal<string>('ALL');
  selectedStatusFilter = signal<string>('ALL');
  searchQuery = signal<string>('');

  // Modals / Drawers State
  isCreateEditModalOpen = signal<boolean>(false);
  isLevelDesignerModalOpen = signal<boolean>(false);
  isMappingModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);

  // Forms
  workflowForm!: FormGroup;
  levelsForm!: FormGroup;
  mappingForm!: FormGroup;

  // Computed / Filtered Workflows
  filteredWorkflows = computed(() => {
    let list = this.workflows();
    const mod = this.selectedModuleFilter();
    const st = this.selectedStatusFilter();
    const q = this.searchQuery().trim().toLowerCase();

    if (mod !== 'ALL') {
      list = list.filter(w => w.moduleCode?.toUpperCase() === mod.toUpperCase());
    }
    if (st !== 'ALL') {
      list = list.filter(w => w.workflowStatus === st);
    }
    if (q) {
      list = list.filter(w =>
        w.workflowName?.toLowerCase().includes(q) ||
        w.workflowDescription?.toLowerCase().includes(q) ||
        w.departmentName?.toLowerCase().includes(q)
      );
    }
    return list;
  });

  // KPI Metrics Computed
  totalWorkflows = computed(() => this.workflows().length);
  publishedCount = computed(() => this.workflows().filter(w => w.workflowStatus === 'PUBLISHED').length);
  draftCount = computed(() => this.workflows().filter(w => w.workflowStatus === 'DRAFT').length);
  totalLevelsConfigured = computed(() =>
    this.workflows().reduce((sum, w) => sum + (w.totalLevels || 0), 0)
  );

  ngOnInit(): void {
    this.initForms();
    this.loadMasterData();
    this.loadWorkflows();
  }

  initForms(): void {
    // 1. Master Workflow Form
    this.workflowForm = this.fb.group({
      workflowId: [0],
      workflowName: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
      workflowDescription: ['', [Validators.maxLength(500)]],
      moduleCode: ['LEAVE', [Validators.required]],
      departmentId: [1, [Validators.required]],
      effectiveFrom: [new Date().toISOString().substring(0, 10), [Validators.required]],
      effectiveTo: [''],
      workflowStatus: ['DRAFT', [Validators.required]],
      isDefault: [true],
      remarks: ['']
    });

    // 2. Levels Designer Form
    this.levelsForm = this.fb.group({
      workflowId: [0, Validators.required],
      levels: this.fb.array([])
    });

    // 3. Officer Mapping Form
    this.mappingForm = this.fb.group({
      workflowId: [0, Validators.required],
      workflowLevelId: [0, Validators.required],
      employeeId: ['', Validators.required],
      approverUserId: ['', Validators.required],
      effectiveFrom: [new Date().toISOString().substring(0, 10), Validators.required],
      effectiveTo: [''],
      isActive: [true]
    });
  }

  get levelsArray(): FormArray {
    return this.levelsForm.get('levels') as FormArray;
  }

  loadMasterData(): void {
    this.workflowService.getWorkflowMasters().subscribe({
      next: data => {
        if (data) {
          this.modules.set(data.modules || []);
          this.departments.set(data.departments || []);
          this.roles.set(data.roles || []);
          this.designations.set(data.designations || []);
          this.officials.set(data.officials || []);
        }
      }
    });
  }

  loadWorkflows(): void {
    this.isLoading.set(true);
    this.clearAlerts();

    this.workflowService.getWorkflows().subscribe({
      next: (list: WorkflowMasterDto[]) => {
        this.workflows.set(list || []);
        this.isLoading.set(false);
      },
      error: () => {
        this.workflows.set([]);
        this.isLoading.set(false);
      }
    });
  }

  // ==================== WORKFLOW MASTER ACTIONS ====================

  openCreateModal(): void {
    this.isEditMode.set(false);
    this.workflowForm.reset({
      workflowId: 0,
      workflowName: '',
      workflowDescription: '',
      moduleCode: 'LEAVE',
      departmentId: this.departments().length > 0 ? this.departments()[0].id : 1,
      effectiveFrom: new Date().toISOString().substring(0, 10),
      effectiveTo: '',
      workflowStatus: 'DRAFT',
      isDefault: true,
      remarks: ''
    });
    this.clearAlerts();
    this.isCreateEditModalOpen.set(true);
  }

  openEditModal(wf: WorkflowMasterDto): void {
    this.isEditMode.set(true);
    this.workflowForm.patchValue({
      workflowId: wf.workflowId,
      workflowName: wf.workflowName,
      workflowDescription: wf.workflowDescription || '',
      moduleCode: wf.moduleCode || 'LEAVE',
      departmentId: wf.departmentId || 1,
      effectiveFrom: wf.effectiveFrom ? wf.effectiveFrom.substring(0, 10) : '',
      effectiveTo: wf.effectiveTo ? wf.effectiveTo.substring(0, 10) : '',
      workflowStatus: wf.workflowStatus || 'DRAFT',
      isDefault: !!wf.isDefault,
      remarks: wf.remarks || ''
    });
    this.clearAlerts();
    this.isCreateEditModalOpen.set(true);
  }

  saveWorkflowMaster(): void {
    if (this.workflowForm.invalid) {
      this.workflowForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.clearAlerts();
    const val = this.workflowForm.value;

    const payload: Partial<WorkflowMasterDto> = {
      workflowName: val.workflowName?.trim(),
      workflowDescription: val.workflowDescription?.trim(),
      moduleCode: val.moduleCode,
      departmentId: Number(val.departmentId),
      effectiveFrom: val.effectiveFrom,
      effectiveTo: val.effectiveTo ? val.effectiveTo : undefined,
      workflowStatus: val.workflowStatus,
      isDefault: !!val.isDefault,
      remarks: val.remarks?.trim()
    };

    if (this.isEditMode()) {
      this.workflowService.updateWorkflow(val.workflowId, payload).subscribe({
        next: res => {
          this.isSaving.set(false);
          this.isCreateEditModalOpen.set(false);
          this.showSuccess('Workflow master updated successfully.');
          this.loadWorkflows();
        },
        error: () => {
          this.isSaving.set(false);
          this.showError('Failed to update workflow master.');
        }
      });
    } else {
      this.workflowService.createWorkflow(payload).subscribe({
        next: res => {
          this.isSaving.set(false);
          this.isCreateEditModalOpen.set(false);
          const newWf = res.data;
          this.showSuccess(`Workflow "${newWf?.workflowName || val.workflowName}" created in database successfully! Now configure its approval levels.`);
          this.loadWorkflows();
          if (newWf) {
            // Automatically proceed to Step 2: Open Level Designer
            setTimeout(() => this.openLevelDesigner(newWf), 300);
          }
        },
        error: () => {
          this.isSaving.set(false);
          this.showError('Failed to create workflow master.');
        }
      });
    }
  }

  publishWorkflow(wf: WorkflowMasterDto): void {
    if (!confirm(`Are you sure you want to publish workflow "${wf.workflowName}"? Once published, it will govern approvals for module ${wf.moduleCode}.`)) {
      return;
    }

    this.workflowService.publishWorkflow(wf.workflowId).subscribe({
      next: () => {
        this.showSuccess(`Workflow "${wf.workflowName}" has been published.`);
        this.loadWorkflows();
      },
      error: () => {
        this.showError('Failed to publish workflow.');
      }
    });
  }

  // ==================== WORKFLOW LEVEL DESIGNER ====================

  openLevelDesigner(wf: WorkflowMasterDto): void {
    this.selectedWorkflow.set(wf);
    this.clearAlerts();
    this.levelsArray.clear();
    this.levelsForm.patchValue({ workflowId: wf.workflowId });
    this.isLevelDesignerModalOpen.set(true);

    this.isLoading.set(true);
    this.workflowService.getWorkflowLevels(wf.workflowId).subscribe({
      next: (levels: WorkflowLevelDto[]) => {
        this.isLoading.set(false);
        this.workflowLevels.set(levels || []);

        if (levels && levels.length > 0) {
          levels.forEach(lvl => this.addLevelGroup(lvl));
        } else {
          // If no levels exist yet, add 2 initial starter levels for user ease
          this.addLevelGroup({
            levelNo: 1,
            levelName: 'Reporting Officer',
            approverType: 'REPORTING_OFFICER',
            actionType: 3, // FORWARD
            isMandatory: true,
            slaDays: 2,
            escalationDays: 3,
            allowForward: true,
            allowReturn: true,
            allowReject: true,
            allowApprove: false,
            displayOrder: 1
          });

          this.addLevelGroup({
            levelNo: 2,
            levelName: 'Final Approver / HOD',
            approverType: 'ROLE',
            approverRoleId: 2,
            actionType: 1, // APPROVE
            isMandatory: true,
            slaDays: 3,
            escalationDays: 5,
            allowForward: false,
            allowReturn: true,
            allowReject: true,
            allowApprove: true,
            displayOrder: 2
          });
        }
      },
      error: () => {
        this.isLoading.set(false);
      }
    });
  }

  addLevelGroup(data?: Partial<WorkflowLevelDto>): void {
    const nextLevelNo = this.levelsArray.length + 1;
    const group = this.fb.group({
      workflowLevelId: [data?.workflowLevelId || 0],
      levelNo: [data?.levelNo || nextLevelNo, [Validators.required, Validators.min(1)]],
      levelCode: [data?.levelCode || `L${nextLevelNo}`],
      levelName: [data?.levelName || `Approval Level ${nextLevelNo}`, [Validators.required, Validators.minLength(2)]],
      approverType: [data?.approverType || 'ROLE', [Validators.required]],
      approverRoleId: [data?.approverRoleId || null],
      approverUserId: [data?.approverUserId || null],
      approverDesignationId: [data?.approverDesignationId || null],
      actionType: [data?.actionType || (nextLevelNo === 1 ? 3 : 1)],
      isMandatory: [data?.isMandatory ?? true],
      slaDays: [data?.slaDays ?? 3, [Validators.min(1)]],
      escalationDays: [data?.escalationDays ?? 5],
      allowForward: [data?.allowForward ?? true],
      allowReturn: [data?.allowReturn ?? true],
      allowReject: [data?.allowReject ?? true],
      allowApprove: [data?.allowApprove ?? (nextLevelNo > 1)],
      displayOrder: [data?.displayOrder || nextLevelNo],
      remarks: [data?.remarks || '']
    });

    this.levelsArray.push(group);
  }

  removeLevelGroup(index: number): void {
    if (this.levelsArray.length <= 1) {
      alert('A workflow must have at least 1 approval level.');
      return;
    }
    this.levelsArray.removeAt(index);
    // Re-index remaining levels
    for (let i = 0; i < this.levelsArray.length; i++) {
      const grp = this.levelsArray.at(i);
      grp.patchValue({
        levelNo: i + 1,
        displayOrder: i + 1,
        levelCode: `L${i + 1}`
      });
    }
  }

  saveWorkflowLevels(): void {
    if (this.levelsForm.invalid) {
      this.levelsForm.markAllAsTouched();
      return;
    }

    const wf = this.selectedWorkflow();
    if (!wf) return;

    this.isSaving.set(true);
    this.clearAlerts();

    const formLevels = this.levelsForm.value.levels as WorkflowLevelDto[];
    const payload = formLevels.map((lvl, idx) => ({
      ...lvl,
      workflowId: wf.workflowId,
      levelNo: idx + 1,
      displayOrder: idx + 1
    }));

    this.workflowService.saveWorkflowLevels(wf.workflowId, payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.isLevelDesignerModalOpen.set(false);
        this.showSuccess(`Approval levels for "${wf.workflowName}" saved successfully.`);
        this.loadWorkflows();
      },
      error: () => {
        this.isSaving.set(false);
        this.showError('Failed to save approval levels.');
      }
    });
  }

  // ==================== OFFICER MAPPING ====================

  openOfficerMapping(wf: WorkflowMasterDto): void {
    this.selectedWorkflow.set(wf);
    this.clearAlerts();
    this.isMappingModalOpen.set(true);
    this.mappingForm.reset({
      workflowId: wf.workflowId,
      workflowLevelId: 0,
      employeeId: '',
      approverUserId: '',
      effectiveFrom: new Date().toISOString().substring(0, 10),
      effectiveTo: '',
      isActive: true
    });

    this.isLoading.set(true);
    this.workflowService.getOfficerMappings(wf.workflowId).subscribe({
      next: (mappings: WorkflowOfficerMappingDto[]) => {
        this.isLoading.set(false);
        this.officerMappings.set(mappings || []);
      },
      error: () => {
        this.isLoading.set(false);
      }
    });

    // Also ensure levels are loaded for dropdown
    this.workflowService.getWorkflowLevels(wf.workflowId).subscribe({
      next: (levels: WorkflowLevelDto[]) => {
        this.workflowLevels.set(levels || []);
      }
    });
  }

  saveOfficerMapping(): void {
    if (this.mappingForm.invalid) {
      this.mappingForm.markAllAsTouched();
      return;
    }

    const wf = this.selectedWorkflow();
    if (!wf) return;

    this.isSaving.set(true);
    this.clearAlerts();

    const val = this.mappingForm.value;
    const payload: WorkflowOfficerMappingDto = {
      workflowId: wf.workflowId,
      workflowLevelId: Number(val.workflowLevelId),
      employeeId: Number(val.employeeId),
      approverUserId: Number(val.approverUserId),
      effectiveFrom: val.effectiveFrom,
      effectiveTo: val.effectiveTo || undefined,
      isActive: !!val.isActive
    };

    this.workflowService.saveOfficerMapping(wf.workflowId, payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.showSuccess('Officer mapping saved successfully.');
        this.openOfficerMapping(wf); // Reload mappings
      },
      error: () => {
        this.isSaving.set(false);
        this.showError('Failed to save officer mapping.');
      }
    });
  }

  // ==================== HELPERS ====================

  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'PUBLISHED': return 'badge-published';
      case 'DRAFT': return 'badge-draft';
      case 'INACTIVE': return 'badge-inactive';
      case 'ARCHIVED': return 'badge-archived';
      default: return 'badge-secondary';
    }
  }

  getApproverTypeLabel(type: ApproverType): string {
    switch (type) {
      case 'REPORTING_OFFICER': return 'Reporting Officer (Dynamic)';
      case 'ROLE': return 'Designated Role (e.g. HOD / HR)';
      case 'DESIGNATION': return 'Designation Based';
      case 'USER': return 'Specific User / Official';
      default: return type;
    }
  }

  showSuccess(msg: string): void {
    this.successMessage.set(msg);
    setTimeout(() => this.successMessage.set(null), 5000);
  }

  showError(msg: string): void {
    this.errorMessage.set(msg);
    setTimeout(() => this.errorMessage.set(null), 5000);
  }

  clearAlerts(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }
}
