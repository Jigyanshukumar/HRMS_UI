import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';

import {
  EmployeeLevelMappingDto,
  EmployeeOfficerMappingDetailDto,
  LevelOfficerAssignmentInput,
  OfficerMappingEmployeeDto,
  OfficerSearchDto,
  SaveEmployeeOfficerMappingRequest,
  WorkflowLevelDto,
  WorkflowMasterDto,
  WorkflowMasterOption,
  WorkflowService
} from '../../../core/services/workflowService/workflow.service';
import { LanguageService } from '../../../core/i18n/language.service';

export type MappingStatusFilter = 'ALL' | 'MAPPED' | 'NOT_MAPPED';

export interface LevelAssignmentState {
  workflowLevelId: number;
  levelNo: number;
  levelCode: string;
  levelName: string;
  isMandatory: boolean;
  employeeType: 'CONTRACTUAL' | 'GOVERNMENT';
  selectedOfficer: OfficerSearchDto | null;
  searchQuery: string;
  isSearching: boolean;
  searchResults: OfficerSearchDto[];
  showDropdown: boolean;
}

@Component({
  selector: 'app-employee-officer-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './employee-officer-mapping.html',
  styleUrl: './employee-officer-mapping.css'
})
export class EmployeeOfficerMappingComponent implements OnInit {
  private readonly workflowService = inject(WorkflowService);
  public readonly language = inject(LanguageService);

  // List State Signals
  employees = signal<OfficerMappingEmployeeDto[]>([]);
  departments = signal<WorkflowMasterOption[]>([]);
  designations = signal<WorkflowMasterOption[]>([]);
  totalCount = signal<number>(0);
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);
  totalPages = computed(() => Math.ceil(this.totalCount() / this.pageSize()) || 1);
  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  successMessage = signal<string | null>(null);

  // Filter State Signals
  searchQuery = signal<string>('');
  selectedDepartment = signal<number>(0);
  selectedDesignation = signal<number>(0);
  selectedStatus = signal<MappingStatusFilter>('ALL');

  // Counts computed from loaded list
  mappedCount = computed(() => this.employees().filter(e => e.isMapped).length);
  unmappedCount = computed(() => this.employees().filter(e => !e.isMapped).length);
  hasActiveFilters = computed(() => 
    !!this.searchQuery().trim() || 
    this.selectedDepartment() > 0 || 
    this.selectedDesignation() > 0 || 
    this.selectedStatus() !== 'ALL'
  );

  // Modal State Signals
  isModalOpen = signal<boolean>(false);
  selectedEmployee = signal<OfficerMappingEmployeeDto | null>(null);
  isModalLoading = signal<boolean>(false);
  isSaving = signal<boolean>(false);
  modalErrorMessage = signal<string | null>(null);

  availableWorkflows = signal<WorkflowMasterDto[]>([]);
  selectedWorkflowId = signal<number | null>(null);
  configuredLevels = signal<WorkflowLevelDto[]>([]);
  levelAssignments = signal<LevelAssignmentState[]>([]);

  effectiveFrom = signal<string>(new Date().toISOString().substring(0, 10));
  effectiveTo = signal<string>('');

  // Search debounce subject for officer autocomplete
  private searchSubject = new Subject<{ level: LevelAssignmentState; query: string }>();

  ngOnInit(): void {
    this.setupSearchSubscription();
    this.loadEmployees();
  }

  private setupSearchSubscription(): void {
    this.searchSubject.pipe(
      debounceTime(250),
      distinctUntilChanged((prev, curr) => prev.level === curr.level && prev.query === curr.query)
    ).subscribe(({ level, query }) => {
      this.executeOfficerSearch(level, query);
    });
  }

  loadEmployees(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.workflowService.getCompletedEmployeesForMapping(
      this.currentPage(),
      this.pageSize(),
      this.searchQuery(),
      this.selectedDepartment(),
      this.selectedDesignation(),
      this.selectedStatus()
    ).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.employees.set(res.data.items ?? []);
          this.totalCount.set(res.data.totalCount ?? 0);
          if (res.data.departments && res.data.departments.length > 0) {
            this.departments.set(res.data.departments);
          }
          if (res.data.designations && res.data.designations.length > 0) {
            this.designations.set(res.data.designations);
          }
        } else {
          this.errorMessage.set(res.message || 'Failed to load employees with 100% completed profiles.');
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Server connection error while loading employee list.');
        this.isLoading.set(false);
      }
    });
  }

  onSearchChange(): void {
    this.currentPage.set(1);
    this.loadEmployees();
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.currentPage.set(1);
    this.loadEmployees();
  }

  setStatusFilter(status: MappingStatusFilter): void {
    this.selectedStatus.set(status);
    this.currentPage.set(1);
    this.loadEmployees();
  }

  onDepartmentChange(deptId: number): void {
    this.selectedDepartment.set(deptId);
    this.currentPage.set(1);
    this.loadEmployees();
  }

  onDesignationChange(desigId: number): void {
    this.selectedDesignation.set(desigId);
    this.currentPage.set(1);
    this.loadEmployees();
  }

  resetAllFilters(): void {
    this.searchQuery.set('');
    this.selectedDepartment.set(0);
    this.selectedDesignation.set(0);
    this.selectedStatus.set('ALL');
    this.currentPage.set(1);
    this.loadEmployees();
  }

  setPage(page: number): void {
    if (page >= 1 && page <= this.totalPages() && page !== this.currentPage()) {
      this.currentPage.set(page);
      this.loadEmployees();
    }
  }

  // ==========================================
  // Modal Actions
  // ==========================================

  openMappingModal(emp: OfficerMappingEmployeeDto): void {
    this.selectedEmployee.set(emp);
    this.isModalOpen.set(true);
    this.isModalLoading.set(true);
    this.modalErrorMessage.set(null);
    this.selectedWorkflowId.set(null);
    this.configuredLevels.set([]);
    this.levelAssignments.set([]);
    this.effectiveFrom.set(new Date().toISOString().substring(0, 10));
    this.effectiveTo.set('');

    // 1. Fetch available workflows
    this.workflowService.getWorkflows('LEAVE', 'ALL').subscribe({
      next: (workflows) => {
        const activeWorkflows = workflows.filter(w => w.isActive);
        this.availableWorkflows.set(activeWorkflows);

        // 2. If employee is already mapped, fetch existing mapping
        if (emp.isMapped) {
          this.loadExistingMapping(emp.employeeId);
        } else {
          // If unmapped, default to first workflow if only 1 exists or wait for user selection
          if (activeWorkflows.length === 1) {
            this.onWorkflowSelect(activeWorkflows[0].workflowId);
          } else if (emp.workflowId) {
            this.onWorkflowSelect(emp.workflowId);
          }
          this.isModalLoading.set(false);
        }
      },
      error: () => {
        this.modalErrorMessage.set('Failed to load active workflows from database.');
        this.isModalLoading.set(false);
      }
    });
  }

  private loadExistingMapping(employeeId: number): void {
    this.workflowService.getEmployeeOfficerMapping(employeeId).subscribe({
      next: (detail: EmployeeOfficerMappingDetailDto | null) => {
        if (detail && detail.workflowId > 0) {
          this.selectedWorkflowId.set(detail.workflowId);
          if (detail.effectiveFrom) {
            this.effectiveFrom.set(detail.effectiveFrom.substring(0, 10));
          }
          if (detail.effectiveTo) {
            this.effectiveTo.set(detail.effectiveTo.substring(0, 10));
          }

          // Fetch levels for this workflow to ensure sequence and structure
          this.workflowService.getWorkflowLevels(detail.workflowId).subscribe({
            next: (levels) => {
              this.configuredLevels.set(levels);
              this.populateLevelAssignments(levels, detail.levels);
              this.isModalLoading.set(false);
            },
            error: () => {
              this.modalErrorMessage.set('Failed to load workflow levels.');
              this.isModalLoading.set(false);
            }
          });
        } else {
          this.isModalLoading.set(false);
        }
      },
      error: () => {
        this.modalErrorMessage.set('Failed to load existing officer mapping.');
        this.isModalLoading.set(false);
      }
    });
  }

  private populateLevelAssignments(
    levels: WorkflowLevelDto[], 
    existingLevels?: EmployeeLevelMappingDto[]
  ): void {
    const existingMap = new Map<number, EmployeeLevelMappingDto>();
    if (existingLevels) {
      for (const ex of existingLevels) {
        existingMap.set(ex.workflowLevelId, ex);
      }
    }

    const stateList: LevelAssignmentState[] = levels.map(lvl => {
      const existing = existingMap.get(lvl.workflowLevelId!);
      let selectedOfficer: OfficerSearchDto | null = null;
      let empType: 'CONTRACTUAL' | 'GOVERNMENT' = 'GOVERNMENT';

      if (existing) {
        empType = existing.approverType === 'CONTRACTUAL' ? 'CONTRACTUAL' : 'GOVERNMENT';
        selectedOfficer = {
          recordId: existing.approverRecordId,
          code: existing.approverCode,
          name: existing.approverName,
          mobile: existing.approverMobile,
          designation: existing.approverDesignation,
          office: existing.approverOffice,
          department: existing.approverDepartment,
          sourceType: empType
        };
      }

      return {
        workflowLevelId: lvl.workflowLevelId!,
        levelNo: lvl.levelNo,
        levelCode: lvl.levelCode || `L${lvl.levelNo}`,
        levelName: lvl.levelName,
        isMandatory: lvl.isMandatory,
        employeeType: empType,
        selectedOfficer: selectedOfficer,
        searchQuery: '',
        isSearching: false,
        searchResults: [],
        showDropdown: false
      };
    });

    stateList.forEach(state => {
      if (!state.selectedOfficer) {
        this.executeOfficerSearch(state, '');
      }
    });

    this.levelAssignments.set(stateList);
  }

  onWorkflowSelect(workflowId: number): void {
    if (!workflowId) {
      this.selectedWorkflowId.set(null);
      this.configuredLevels.set([]);
      this.levelAssignments.set([]);
      return;
    }

    this.selectedWorkflowId.set(workflowId);
    this.isModalLoading.set(true);
    this.modalErrorMessage.set(null);

    this.workflowService.getWorkflowLevels(workflowId).subscribe({
      next: (levels) => {
        this.configuredLevels.set(levels);
        this.populateLevelAssignments(levels);
        this.isModalLoading.set(false);
      },
      error: () => {
        this.modalErrorMessage.set('Failed to load configured levels for selected workflow.');
        this.isModalLoading.set(false);
      }
    });
  }

  onEmployeeTypeChange(level: LevelAssignmentState): void {
    // Changing Employee Type of one level does not affect others
    level.selectedOfficer = null;
    level.searchQuery = '';
    level.searchResults = [];
    level.showDropdown = true;
    this.executeOfficerSearch(level, '');
  }

  toggleDropdown(level: LevelAssignmentState, event?: MouseEvent): void {
    if (event) {
      event.stopPropagation();
    }
    level.showDropdown = !level.showDropdown;
    if (level.showDropdown) {
      this.levelAssignments().forEach(l => {
        if (l !== level) l.showDropdown = false;
      });
      if (level.searchResults.length === 0) {
        this.executeOfficerSearch(level, level.searchQuery ? level.searchQuery.trim() : '');
      }
    }
  }

  openDropdown(level: LevelAssignmentState): void {
    level.showDropdown = true;
    this.levelAssignments().forEach(l => {
      if (l !== level) l.showDropdown = false;
    });
    if (level.searchResults.length === 0) {
      this.executeOfficerSearch(level, level.searchQuery ? level.searchQuery.trim() : '');
    }
  }

  onSearchInput(level: LevelAssignmentState): void {
    level.isSearching = true;
    level.showDropdown = true;
    this.searchSubject.next({ level, query: level.searchQuery ? level.searchQuery.trim() : '' });
  }

  private executeOfficerSearch(level: LevelAssignmentState, query: string): void {
    level.isSearching = true;
    const currentEmp = this.selectedEmployee();
    const excludeId = currentEmp?.employeeId;

    this.workflowService.searchOfficers(level.employeeType, query, 50, excludeId).subscribe({
      next: (results) => {
        // Enforce business rule: employee cannot be their own approver/RO
        level.searchResults = results.filter(r => {
          if (!currentEmp) return true;
          // Exclude identical record ID for Contractual
          if (r.sourceType === 'CONTRACTUAL' && r.recordId === currentEmp.employeeId) return false;
          // Exclude identical employee code
          if (r.code && currentEmp.employeeCode && r.code.trim().toLowerCase() === currentEmp.employeeCode.trim().toLowerCase()) return false;
          // Exclude identical mobile number
          if (r.mobile && currentEmp.officialMobile && r.mobile.trim() === currentEmp.officialMobile.trim()) return false;
          // Exclude identical employee name (case-insensitive)
          if (r.name && currentEmp.employeeName && r.name.trim().toLowerCase() === currentEmp.employeeName.trim().toLowerCase()) return false;
          return true;
        });
        level.isSearching = false;
      },
      error: () => {
        level.searchResults = [];
        level.isSearching = false;
      }
    });
  }

  selectOfficer(level: LevelAssignmentState, officer: OfficerSearchDto): void {
    const currentEmp = this.selectedEmployee();
    if (currentEmp) {
      const isSelf = 
        (officer.sourceType === 'CONTRACTUAL' && officer.recordId === currentEmp.employeeId) ||
        (officer.code && currentEmp.employeeCode && officer.code.trim().toLowerCase() === currentEmp.employeeCode.trim().toLowerCase()) ||
        (officer.mobile && currentEmp.officialMobile && officer.mobile.trim() === currentEmp.officialMobile.trim()) ||
        (officer.name && currentEmp.employeeName && officer.name.trim().toLowerCase() === currentEmp.employeeName.trim().toLowerCase());

      if (isSelf) {
        this.modalErrorMessage.set(`Employee ${currentEmp.employeeName} cannot be assigned as their own reporting officer / approver.`);
        return;
      }
    }

    level.selectedOfficer = officer;
    level.searchQuery = '';
    level.searchResults = [];
    level.showDropdown = false;
    this.modalErrorMessage.set(null);
  }

  clearOfficer(level: LevelAssignmentState): void {
    level.selectedOfficer = null;
    level.searchQuery = '';
    level.searchResults = [];
    level.showDropdown = true;
    this.executeOfficerSearch(level, '');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.officer-dropdown-combobox')) {
      this.levelAssignments().forEach(l => l.showDropdown = false);
    }
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedEmployee.set(null);
    this.levelAssignments.set([]);
    this.modalErrorMessage.set(null);
  }

  saveMapping(): void {
    const emp = this.selectedEmployee();
    const wfId = this.selectedWorkflowId();
    const levels = this.levelAssignments();

    if (!emp) {
      this.modalErrorMessage.set('No employee selected.');
      return;
    }

    if (!wfId) {
      this.modalErrorMessage.set('Please select an active workflow.');
      return;
    }

    // Validation: Verify all mandatory levels have an assigned officer
    for (const lvl of levels) {
      if (lvl.isMandatory && !lvl.selectedOfficer) {
        this.modalErrorMessage.set(
          `Level ${lvl.levelCode} (${lvl.levelName}) is mandatory. Please select an officer.`
        );
        return;
      }

      // Business Rule: An employee cannot be their own reporting officer or approver
      if (lvl.selectedOfficer && emp) {
        const isSelf = 
          (lvl.selectedOfficer.sourceType === 'CONTRACTUAL' && lvl.selectedOfficer.recordId === emp.employeeId) ||
          (lvl.selectedOfficer.code && emp.employeeCode && lvl.selectedOfficer.code.trim().toLowerCase() === emp.employeeCode.trim().toLowerCase()) ||
          (lvl.selectedOfficer.mobile && emp.officialMobile && lvl.selectedOfficer.mobile.trim() === emp.officialMobile.trim()) ||
          (lvl.selectedOfficer.name && emp.employeeName && lvl.selectedOfficer.name.trim().toLowerCase() === emp.employeeName.trim().toLowerCase());

        if (isSelf) {
          this.modalErrorMessage.set(`Employee '${emp.employeeName}' cannot be assigned as their own reporting officer or approver at ${lvl.levelName}.`);
          return;
        }
      }
    }

    const assignments: LevelOfficerAssignmentInput[] = levels
      .filter(l => l.selectedOfficer !== null)
      .map(l => ({
        workflowLevelId: l.workflowLevelId,
        approverType: l.employeeType,
        approverRecordId: l.selectedOfficer!.recordId
      }));

    if (assignments.length === 0) {
      this.modalErrorMessage.set('Please assign an officer to at least one level.');
      return;
    }

    const payload: SaveEmployeeOfficerMappingRequest = {
      employeeId: emp.employeeId,
      workflowId: wfId,
      effectiveFrom: this.effectiveFrom() || undefined,
      effectiveTo: this.effectiveTo() || undefined,
      levelAssignments: assignments
    };

    this.isSaving.set(true);
    this.modalErrorMessage.set(null);

    this.workflowService.saveEmployeeOfficerMapping(payload).subscribe({
      next: (res) => {
        this.isSaving.set(false);
        if (res.success) {
          this.closeModal();
          this.successMessage.set(
            `Officer mapping for ${emp.employeeName} (${emp.employeeCode}) was saved successfully!`
          );
          setTimeout(() => this.successMessage.set(null), 5000);
          this.loadEmployees();
        } else {
          this.modalErrorMessage.set(res.message || 'Failed to save officer mapping.');
        }
      },
      error: (err) => {
        this.isSaving.set(false);
        this.modalErrorMessage.set(err?.error?.message || 'Server error while saving officer mapping.');
      }
    });
  }
}
