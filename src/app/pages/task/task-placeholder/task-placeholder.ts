import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-task-placeholder',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="task-placeholder-container">
      <div class="placeholder-card">
        <div class="icon-circle" [ngClass]="submodule === 'grievance' ? 'icon-grievance' : 'icon-payroll'">
          <i class="bi" [ngClass]="submodule === 'grievance' ? 'bi-chat-left-dots-fill' : 'bi-wallet2'"></i>
        </div>
        <h3 class="title">Task &rarr; {{ submodule === 'grievance' ? 'Grievance Redressal' : 'Payroll Workflow' }}</h3>
        <p class="subtitle">
          This submodule is configured in the database dynamic menu hierarchy and will be enabled in the upcoming release.
        </p>
        <div class="status-pill">
          <i class="bi bi-clock-history me-1"></i> Module Ready for Business Process Definition
        </div>
      </div>
    </div>
  `,
  styles: [`
    .task-placeholder-container {
      padding: 3rem 1.5rem;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .placeholder-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 3rem 2.5rem;
      text-align: center;
      max-width: 580px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
    }
    .icon-circle {
      width: 72px;
      height: 72px;
      border-radius: 50%;
      margin: 0 auto 1.5rem auto;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 2rem;
    }
    .icon-grievance {
      background: #fef3c7;
      color: #d97706;
    }
    .icon-payroll {
      background: #ecfdf5;
      color: #059669;
    }
    .title {
      font-size: 1.35rem;
      font-weight: 700;
      color: #1e293b;
      margin-bottom: 0.5rem;
    }
    .subtitle {
      font-size: 0.95rem;
      color: #64748b;
      line-height: 1.5;
      margin-bottom: 1.5rem;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      background: #f1f5f9;
      color: #475569;
      padding: 0.45rem 1rem;
      border-radius: 20px;
      font-size: 0.85rem;
      font-weight: 600;
      border: 1px solid #cbd5e1;
    }
  `]
})
export class TaskPlaceholderComponent {
  @Input() submodule: 'grievance' | 'payroll' = 'grievance';
}
