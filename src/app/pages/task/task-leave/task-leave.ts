import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskLeaveDetail, TaskLeaveItem, TaskService, WorkflowActionHistoryItem } from '../../../core/services/taskService/task.service';
import { AuthSessionService } from '../../../core/auth/auth-session.service';
import { LanguageService } from '../../../core/i18n/language.service';

@Component({
  selector: 'app-task-leave',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './task-leave.html',
  styleUrl: './task-leave.css'
})
export class TaskLeaveComponent implements OnInit {
  private taskService = inject(TaskService);
  private authSession = inject(AuthSessionService);
  public readonly language = inject(LanguageService);

  // Listing State
  leaves = signal<TaskLeaveItem[]>([]);
  totalCount = signal<number>(0);
  totalPages = signal<number>(0);
  page = signal<number>(1);
  pageSize = signal<number>(10);
  loading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  // Filters
  searchQuery = '';
  selectedStatus: string = 'PENDING';
  fromDate = '';
  toDate = '';

  // Detail & Action Modal State
  selectedLeaveId = signal<number | null>(null);
  leaveDetail = signal<TaskLeaveDetail | null>(null);
  detailLoading = signal<boolean>(false);
  actionModalOpen = signal<boolean>(false);
  actionRemarks = '';
  actionRemarksError = signal<string | null>(null);
  actionSubmitting = signal<boolean>(false);

  // Notification Toast
  toastMessage = signal<{ type: 'success' | 'danger' | 'info'; text: string } | null>(null);

  ngOnInit(): void {
    this.loadAssignedLeaves();
  }

  loadAssignedLeaves(pageNo: number = 1): void {
    this.page.set(pageNo);
    this.loading.set(true);
    this.errorMessage.set(null);

    this.taskService.getAssignedLeaves(
      this.searchQuery,
      this.selectedStatus,
      this.fromDate || undefined,
      this.toDate || undefined,
      this.page(),
      this.pageSize()
    ).subscribe({
      next: (res: any) => {
        this.loading.set(false);
        if (res.success && res.data) {
          this.leaves.set(res.data.items ?? []);
          this.totalCount.set(res.data.totalCount ?? 0);
          this.totalPages.set(res.data.totalPages ?? 0);
        } else {
          this.leaves.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.errorMessage.set(res.message || 'Failed to load assigned leave tasks.');
        }
      },
      error: (err: any) => {
        this.loading.set(false);
        this.leaves.set([]);
        this.errorMessage.set('Error communicating with server.');
      }
    });
  }

  onFilterStatus(status: string): void {
    this.selectedStatus = status;
    this.loadAssignedLeaves(1);
  }

  onSearch(): void {
    this.loadAssignedLeaves(1);
  }

  onResetFilters(): void {
    this.searchQuery = '';
    this.selectedStatus = 'PENDING';
    this.fromDate = '';
    this.toDate = '';
    this.loadAssignedLeaves(1);
  }

  openActionModal(leave: TaskLeaveItem): void {
    this.selectedLeaveId.set(leave.leaveId);
    this.actionRemarks = '';
    this.actionRemarksError.set(null);
    this.actionModalOpen.set(true);
    this.detailLoading.set(true);

    this.taskService.getLeaveDetail(leave.leaveId).subscribe({
      next: (res: any) => {
        this.detailLoading.set(false);
        if (res.success && res.data) {
          this.leaveDetail.set(res.data);
        } else {
          this.showToast('danger', res.message || 'Failed to load details.');
          this.closeActionModal();
        }
      },
      error: () => {
        this.detailLoading.set(false);
        this.showToast('danger', 'Unable to load leave details.');
        this.closeActionModal();
      }
    });
  }

  closeActionModal(): void {
    this.actionModalOpen.set(false);
    this.selectedLeaveId.set(null);
    this.leaveDetail.set(null);
    this.actionRemarks = '';
    this.actionRemarksError.set(null);
  }

  performAction(action: 'FORWARD' | 'APPROVE' | 'REJECT'): void {
    const leave = this.leaveDetail()?.leave;
    if (!leave) return;

    if (action === 'REJECT' && (!this.actionRemarks || !this.actionRemarks.trim())) {
      this.actionRemarksError.set('Rejection remarks are mandatory. Please provide a clear reason.');
      return;
    }

    this.actionRemarksError.set(null);
    this.actionSubmitting.set(true);

    this.taskService.processAction({
      leaveId: leave.leaveId,
      action: action,
      remarks: this.actionRemarks.trim() || undefined
    }).subscribe({
      next: (res: any) => {
        this.actionSubmitting.set(false);
        if (res.success) {
          this.showToast('success', res.message || `Action ${action} completed successfully.`);
          this.closeActionModal();
          this.loadAssignedLeaves(this.page());
        } else {
          this.actionRemarksError.set(res.message || 'Action failed.');
          this.showToast('danger', res.message || 'Action failed.');
        }
      },
      error: (err: any) => {
        this.actionSubmitting.set(false);
        const msg = err?.error?.message || 'Server error while executing workflow action.';
        this.actionRemarksError.set(msg);
        this.showToast('danger', msg);
      }
    });
  }

  getStatusClass(status: string): string {
    switch ((status || '').toUpperCase()) {
      case 'PENDING':
        return 'badge-pending';
      case 'APPROVED':
        return 'badge-approved';
      case 'REJECTED':
        return 'badge-rejected';
      case 'CANCELLED':
        return 'badge-cancelled';
      default:
        return 'badge-secondary';
    }
  }

  getActionBadgeClass(actionType: string): string {
    switch ((actionType || '').toUpperCase()) {
      case 'SUBMITTED':
        return 'bg-info text-white';
      case 'FORWARD':
        return 'bg-primary text-white';
      case 'APPROVE':
        return 'bg-success text-white';
      case 'REJECT':
        return 'bg-danger text-white';
      default:
        return 'bg-secondary text-white';
    }
  }

  showToast(type: 'success' | 'danger' | 'info', text: string): void {
    this.toastMessage.set({ type, text });
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 5000);
  }

  getPagesArray(): number[] {
    const total = this.totalPages();
    const current = this.page();
    const pages: number[] = [];
    const maxVisible = 5;

    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + maxVisible - 1);
    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }

    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }
}
