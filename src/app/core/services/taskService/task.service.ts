import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { ApiService } from '../api.service';
import { API_ENDPOINT } from '../../apiEndpoints/api-endpoints';
import { ApiResponse } from '../../auth/auth.models';

export interface TaskLeaveItem {
  leaveId: number;
  applicationNo: string;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designationName?: string;
  departmentName?: string;
  officeName?: string;
  leaveTypeId: number;
  leaveTypeCode: string;
  leaveReason?: string;
  fromDate: string;
  toDate: string;
  totalDays: number;
  isHalfDay: boolean;
  appliedDate: string;
  workflowId?: number;
  workflowName?: string;
  currentWorkflowLevelId?: number;
  currentLevelNo: number;
  currentLevelName: string;
  currentApproverId?: number;
  currentApproverType?: string;
  leaveStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  latestRemarks?: string;
  allowForward: boolean;
  allowReject: boolean;
  allowApprove: boolean;
  isFinalLevel: boolean;
  nextLevelNo?: number;
  nextLevelName?: string;
}

export interface WorkflowActionHistoryItem {
  actionId: number;
  workflowInstanceRef: number;
  workflowId: number;
  levelId?: number;
  levelNo?: number;
  levelName?: string;
  actionBy: number;
  actionByName?: string;
  actionByDesignation?: string;
  actionByType?: string;
  actionType: string;
  previousStatus?: string;
  newStatus?: string;
  actionRemarks?: string;
  nextToLevelId?: number;
  nextToUserId?: number;
  nextToUserName?: string;
  actionDate: string;
}

export interface TaskLeaveDetail {
  leave: TaskLeaveItem;
  auditHistory: WorkflowActionHistoryItem[];
  availableBalance: number;
  pendingBalance: number;
  consumedBalance: number;
}

export interface TaskLeavePagedResponse {
  items: TaskLeaveItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TaskLeaveActionRequest {
  leaveId: number;
  action: 'FORWARD' | 'APPROVE' | 'REJECT';
  remarks?: string;
}

export interface TaskLeaveActionResult {
  success: boolean;
  message: string;
  leaveId: number;
  newStatus: string;
  nextLevelNo?: number;
  nextLevelName?: string;
  nextApproverName?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TaskService {
  private readonly api = inject(ApiService);

  getAssignedLeaves(
    search?: string,
    status?: string,
    fromDate?: string,
    toDate?: string,
    page: number = 1,
    pageSize: number = 10
  ): Observable<ApiResponse<TaskLeavePagedResponse>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }
    if (status && status.trim()) {
      params = params.set('status', status.trim());
    }
    if (fromDate) {
      params = params.set('fromDate', fromDate);
    }
    if (toDate) {
      params = params.set('toDate', toDate);
    }

    return this.api.get<ApiResponse<TaskLeavePagedResponse>>(API_ENDPOINT.TASK.LEAVE_LIST, { params }).pipe(
      catchError(err => {
        return of({
          success: false,
          message: err?.error?.message || 'Failed to fetch assigned leave tasks.',
          data: { items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 0 }
        });
      })
    );
  }

  getLeaveDetail(leaveId: number): Observable<ApiResponse<TaskLeaveDetail>> {
    return this.api.get<ApiResponse<TaskLeaveDetail>>(API_ENDPOINT.TASK.LEAVE_DETAIL(leaveId)).pipe(
      catchError(err => {
        return of({
          success: false,
          message: err?.error?.message || 'Failed to fetch leave details.',
          data: undefined as any
        });
      })
    );
  }

  processAction(request: TaskLeaveActionRequest): Observable<ApiResponse<TaskLeaveActionResult>> {
    return this.api.post<ApiResponse<TaskLeaveActionResult>>(API_ENDPOINT.TASK.LEAVE_ACTION, request).pipe(
      catchError(err => {
        return of({
          success: false,
          message: err?.error?.message || 'Failed to process workflow action.',
          data: undefined as any
        });
      })
    );
  }
}
