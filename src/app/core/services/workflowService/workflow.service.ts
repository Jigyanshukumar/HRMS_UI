import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { ApiService } from '../api.service';
import { API_ENDPOINT } from '../../apiEndpoints/api-endpoints';
import { ApiResponse } from '../../auth/auth.models';

export type ApproverType = 'REPORTING_OFFICER' | 'ROLE' | 'USER' | 'DESIGNATION';
export type WorkflowStatus = 'DRAFT' | 'PUBLISHED' | 'INACTIVE' | 'ARCHIVED';

export interface WorkflowMasterDto {
  workflowId: number;
  workflowName: string;
  workflowDescription?: string;
  moduleCode: string;
  departmentId?: number;
  departmentName?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  workflowStatus: WorkflowStatus;
  versionNo: number;
  isDefault: boolean;
  remarks?: string;
  isActive: boolean;
  totalLevels?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowLevelDto {
  workflowLevelId?: number;
  workflowId?: number;
  levelNo: number;
  levelCode?: string;
  levelName: string;
  approverType: ApproverType;
  approverRoleId?: number;
  approverRoleName?: string;
  approverUserId?: number;
  approverUserName?: string;
  approverDesignationId?: number;
  approverDesignationName?: string;
  actionType: number;
  isMandatory: boolean;
  slaDays?: number;
  escalationDays?: number;
  allowForward: boolean;
  allowReturn: boolean;
  allowReject: boolean;
  allowApprove: boolean;
  displayOrder: number;
  levelStatus?: number;
  remarks?: string;
}

export interface WorkflowOfficerMappingDto {
  officerMappingId?: number;
  workflowId: number;
  workflowLevelId: number;
  levelName?: string;
  employeeId: number;
  employeeName?: string;
  employeeCode?: string;
  approverUserId: number;
  approverUserName?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  isActive: boolean;
}

export interface WorkflowMasterOption {
  id: number | string;
  name: string;
  code?: string;
}

export interface WorkflowMasterDataResponse {
  modules: WorkflowMasterOption[];
  departments: WorkflowMasterOption[];
  roles: WorkflowMasterOption[];
  designations: WorkflowMasterOption[];
  officials: WorkflowMasterOption[];
}

export interface OfficerMappingEmployeeDto {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designationId?: number;
  designationName?: string;
  officeId?: number;
  officeName?: string;
  departmentId?: number;
  departmentName?: string;
  officialMobile?: string;
  profileCompletion: number;
  isMapped: boolean;
  mappingStatus: string;
  workflowId?: number;
  workflowName?: string;
}

export interface OfficerMappingEmployeeListResponse {
  items: OfficerMappingEmployeeDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  departments: WorkflowMasterOption[];
  designations: WorkflowMasterOption[];
}

export interface OfficerSearchDto {
  recordId: number;
  code: string;
  name: string;
  mobile?: string;
  designation?: string;
  office?: string;
  department?: string;
  sourceType: 'CONTRACTUAL' | 'GOVERNMENT';
}

export interface LevelOfficerAssignmentInput {
  workflowLevelId: number;
  approverType: 'CONTRACTUAL' | 'GOVERNMENT';
  approverRecordId: number;
}

export interface SaveEmployeeOfficerMappingRequest {
  employeeId: number;
  workflowId: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  levelAssignments: LevelOfficerAssignmentInput[];
}

export interface EmployeeLevelMappingDto {
  workflowLevelId: number;
  levelNo: number;
  levelCode: string;
  levelName: string;
  isMandatory: boolean;
  approverType: 'CONTRACTUAL' | 'GOVERNMENT';
  approverRecordId: number;
  approverCode: string;
  approverName: string;
  approverMobile?: string;
  approverDesignation?: string;
  approverOffice?: string;
  approverDepartment?: string;
  effectiveFrom: string;
  effectiveTo?: string;
}

export interface EmployeeOfficerMappingDetailDto {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designationName?: string;
  officeName?: string;
  departmentName?: string;
  officialMobile?: string;
  workflowId: number;
  workflowName: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  levels: EmployeeLevelMappingDto[];
}

@Injectable({
  providedIn: 'root'
})
export class WorkflowService {
  private readonly api = inject(ApiService);

  /**
   * Fetch all configured workflows with optional module / status filtering
   */
  getWorkflows(moduleCode?: string, status?: string): Observable<WorkflowMasterDto[]> {
    let params = new HttpParams();
    if (moduleCode && moduleCode !== 'ALL') {
      params = params.set('moduleCode', moduleCode);
    }
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }

    const options = params.keys().length > 0 ? { params } : undefined;

    return this.api.get<ApiResponse<WorkflowMasterDto[]>>(API_ENDPOINT.WORKFLOW.LIST, options).pipe(
      map(res => res?.data ?? []),
      catchError(err => {
        console.error('WorkflowService.getWorkflows error:', err);
        return of([]);
      })
    );
  }

  /**
   * Fetch a single workflow by ID
   */
  getWorkflowById(id: number): Observable<WorkflowMasterDto | null> {
    return this.api.get<ApiResponse<WorkflowMasterDto>>(API_ENDPOINT.WORKFLOW.GET_BY_ID(id)).pipe(
      map(res => res?.data ?? null),
      catchError(err => {
        console.error('WorkflowService.getWorkflowById error:', err);
        return of(null);
      })
    );
  }

  /**
   * Create a new Workflow Master
   */
  createWorkflow(payload: Partial<WorkflowMasterDto>): Observable<ApiResponse<WorkflowMasterDto>> {
    return this.api.post<ApiResponse<WorkflowMasterDto>>(API_ENDPOINT.WORKFLOW.CREATE, payload).pipe(
      catchError(err => of({ success: false, message: err?.message || 'Failed to create workflow.' }))
    );
  }

  /**
   * Update an existing Workflow Master
   */
  updateWorkflow(id: number, payload: Partial<WorkflowMasterDto>): Observable<ApiResponse<WorkflowMasterDto>> {
    return this.api.post<ApiResponse<WorkflowMasterDto>>(API_ENDPOINT.WORKFLOW.UPDATE(id), payload).pipe(
      catchError(err => of({ success: false, message: err?.message || 'Failed to update workflow.' }))
    );
  }

  /**
   * Publish a draft workflow
   */
  publishWorkflow(id: number): Observable<ApiResponse<boolean>> {
    return this.api.post<ApiResponse<boolean>>(API_ENDPOINT.WORKFLOW.PUBLISH(id), {}).pipe(
      catchError(err => of({ success: false, message: err?.message || 'Failed to publish workflow.' }))
    );
  }

  /**
   * Fetch approval levels configured for a workflow
   */
  getWorkflowLevels(workflowId: number): Observable<WorkflowLevelDto[]> {
    return this.api.get<ApiResponse<WorkflowLevelDto[]>>(API_ENDPOINT.WORKFLOW.GET_LEVELS(workflowId)).pipe(
      map(res => res?.data ?? []),
      catchError(err => {
        console.error('WorkflowService.getWorkflowLevels error:', err);
        return of([]);
      })
    );
  }

  /**
   * Save (insert/update) workflow hierarchy levels
   */
  saveWorkflowLevels(workflowId: number, levels: WorkflowLevelDto[]): Observable<ApiResponse<WorkflowLevelDto[]>> {
    return this.api.post<ApiResponse<WorkflowLevelDto[]>>(API_ENDPOINT.WORKFLOW.SAVE_LEVELS(workflowId), levels).pipe(
      catchError(err => of({ success: false, message: err?.message || 'Failed to save workflow levels.' }))
    );
  }

  /**
   * Fetch officer mappings for a workflow
   */
  getOfficerMappings(workflowId: number): Observable<WorkflowOfficerMappingDto[]> {
    return this.api.get<ApiResponse<WorkflowOfficerMappingDto[]>>(API_ENDPOINT.WORKFLOW.GET_OFFICER_MAPPINGS(workflowId)).pipe(
      map(res => res?.data ?? []),
      catchError(err => {
        console.error('WorkflowService.getOfficerMappings error:', err);
        return of([]);
      })
    );
  }

  /**
   * Save employee-to-officer workflow mapping
   */
  saveOfficerMapping(workflowId: number, mapping: WorkflowOfficerMappingDto): Observable<ApiResponse<WorkflowOfficerMappingDto>> {
    return this.api.post<ApiResponse<WorkflowOfficerMappingDto>>(API_ENDPOINT.WORKFLOW.SAVE_OFFICER_MAPPINGS(workflowId), mapping).pipe(
      catchError(err => of({ success: false, message: err?.message || 'Failed to save officer mapping.' }))
    );
  }

  /**
   * Fetch master dropdown data (Modules, Roles, Designations, Departments)
   */
  getWorkflowMasters(): Observable<WorkflowMasterDataResponse> {
    return this.api.get<ApiResponse<WorkflowMasterDataResponse>>(API_ENDPOINT.WORKFLOW.MASTERS).pipe(
      map(res => res?.data ?? {
        modules: [
          { id: 'LEAVE', name: 'Leave Management' },
          { id: 'ATTENDANCE', name: 'Attendance Regularization' },
          { id: 'TOUR', name: 'Tour / Travel Request' }
        ],
        departments: [
          { id: 1, name: 'General Administration Department' }
        ],
        roles: [
          { id: 1, name: 'Reporting Officer' },
          { id: 2, name: 'Head of Department (HOD)' },
          { id: 3, name: 'Department Admin (DADM)' },
          { id: 4, name: 'Super Admin' }
        ],
        designations: [
          { id: 1, name: 'Senior Developer' },
          { id: 2, name: 'Project Manager' },
          { id: 3, name: 'Administrative Officer' }
        ],
        officials: []
      }),
      catchError(err => {
        console.error('WorkflowService.getWorkflowMasters error:', err);
        return of({
          modules: [
            { id: 'LEAVE', name: 'Leave Management' },
            { id: 'ATTENDANCE', name: 'Attendance Regularization' },
            { id: 'TOUR', name: 'Tour / Travel Request' }
          ],
          departments: [
            { id: 1, name: 'General Administration Department' }
          ],
          roles: [
            { id: 1, name: 'Reporting Officer' },
            { id: 2, name: 'Head of Department (HOD)' },
            { id: 3, name: 'Department Admin (DADM)' },
            { id: 4, name: 'Super Admin' }
          ],
          designations: [
            { id: 1, name: 'Senior Developer' },
            { id: 2, name: 'Project Manager' },
            { id: 3, name: 'Administrative Officer' }
          ],
          officials: []
        });
      })
    );
  }

  /**
   * Fetch 100% completed profile employees for officer mapping with filters and pagination
   */
  getCompletedEmployeesForMapping(
    page: number = 1,
    pageSize: number = 10,
    search?: string,
    departmentId?: number,
    designationId?: number,
    mappingStatus?: string
  ): Observable<ApiResponse<OfficerMappingEmployeeListResponse>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());

    if (search && search.trim()) {
      params = params.set('search', search.trim());
    }
    if (departmentId && departmentId > 0) {
      params = params.set('departmentId', departmentId.toString());
    }
    if (designationId && designationId > 0) {
      params = params.set('designationId', designationId.toString());
    }
    if (mappingStatus && mappingStatus !== 'ALL') {
      params = params.set('mappingStatus', mappingStatus);
    }

    return this.api.get<ApiResponse<OfficerMappingEmployeeListResponse>>(
      API_ENDPOINT.WORKFLOW.OFFICER_MAPPING_EMPLOYEES,
      { params }
    ).pipe(
      catchError(err => of({
        success: false,
        message: err?.error?.message || err?.message || 'Failed to load employee list.',
        data: {
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: 10,
          totalPages: 0,
          departments: [],
          designations: []
        }
      }))
    );
  }

  /**
   * Search officers dynamically from employee_master (CONTRACTUAL) or official_master (GOVERNMENT)
   */
  searchOfficers(
    employeeType: 'CONTRACTUAL' | 'GOVERNMENT',
    query?: string,
    limit: number = 25,
    excludeEmployeeId?: number
  ): Observable<OfficerSearchDto[]> {
    let params = new HttpParams()
      .set('employeeType', employeeType)
      .set('limit', limit.toString());

    if (query && query.trim()) {
      params = params.set('query', query.trim());
    }

    if (excludeEmployeeId && excludeEmployeeId > 0) {
      params = params.set('excludeEmployeeId', excludeEmployeeId.toString());
    }

    return this.api.get<ApiResponse<OfficerSearchDto[]>>(
      API_ENDPOINT.WORKFLOW.SEARCH_OFFICERS,
      { params }
    ).pipe(
      map(res => res?.data ?? []),
      catchError(err => {
        console.error('WorkflowService.searchOfficers error:', err);
        return of([]);
      })
    );
  }

  /**
   * Fetch existing officer mapping detail for an employee
   */
  getEmployeeOfficerMapping(employeeId: number): Observable<EmployeeOfficerMappingDetailDto | null> {
    return this.api.get<ApiResponse<EmployeeOfficerMappingDetailDto>>(
      API_ENDPOINT.WORKFLOW.GET_EMPLOYEE_OFFICER_MAPPING(employeeId)
    ).pipe(
      map(res => res?.data ?? null),
      catchError(err => {
        console.error('WorkflowService.getEmployeeOfficerMapping error:', err);
        return of(null);
      })
    );
  }

  /**
   * Save or update an employee's workflow officer mapping
   */
  saveEmployeeOfficerMapping(
    request: SaveEmployeeOfficerMappingRequest
  ): Observable<ApiResponse<EmployeeOfficerMappingDetailDto>> {
    return this.api.post<ApiResponse<EmployeeOfficerMappingDetailDto>>(
      API_ENDPOINT.WORKFLOW.SAVE_EMPLOYEE_OFFICER_MAPPING,
      request
    ).pipe(
      catchError(err => of({
        success: false,
        message: err?.error?.message || err?.message || 'Failed to save officer mapping.'
      }))
    );
  }
}
