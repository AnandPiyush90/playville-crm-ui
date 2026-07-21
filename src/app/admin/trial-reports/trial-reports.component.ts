import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BranchDto, CrmApiService, StaffDto, TrialConversionReportRow, TrialFunnelReport } from '../crm-api.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';

@Component({
  selector: 'app-trial-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadingSpinnerComponent],
  templateUrl: './trial-reports.component.html',
  styleUrls: ['./trial-reports.component.scss'],
})
export class TrialReportsComponent implements OnInit {
  from = '';
  to = '';
  branchId: number | null = null;
  staffId: number | null = null;
  leadSource = '';
  campaignCode = '';
  page = 0;
  size = 50;
  branches: BranchDto[] = [];
  staff: StaffDto[] = [];
  funnel?: TrialFunnelReport;
  conversions: TrialConversionReportRow[] = [];
  loading = false;
  error = '';

  constructor(private api: CrmApiService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.loadLookups();
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.page = 0;
    this.api.getTrialFunnel(this.filters()).subscribe({
      next: (funnel) => {
        this.funnel = funnel;
        this.loadConversions();
      },
      error: (error) => {
        this.funnel = undefined;
        this.conversions = [];
        this.loading = false;
        this.error = error?.error?.message || error?.message || 'Unable to load trial reporting.';
        this.cdr.detectChanges();
      },
    });
  }

  private loadConversions() {
    this.api.getTrialConversions(this.filters()).subscribe({
      next: (result) => {
        this.conversions = this.asArray(result);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.conversions = [];
        this.loading = false;
        this.error = error?.error?.message || error?.message || 'Unable to load trial conversions.';
        this.cdr.detectChanges();
      },
    });
  }

  conversionRate() {
    const value = this.funnel?.conversionRate;
    return value == null ? '-' : `${value.toFixed(1)}%`;
  }

  nextPage() {
    this.page += 1;
    this.loadConversionsPage();
  }

  previousPage() {
    if (this.page === 0) return;
    this.page -= 1;
    this.loadConversionsPage();
  }

  private loadConversionsPage() {
    this.loading = true;
    this.api.getTrialConversions(this.filters()).subscribe({
      next: (result) => {
        this.conversions = this.asArray(result);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.conversions = [];
        this.loading = false;
        this.error = error?.error?.message || error?.message || 'Unable to load trial conversions.';
        this.cdr.detectChanges();
      },
    });
  }

  private loadLookups() {
    this.api.listBranches().subscribe({
      next: (branches) => {
        this.branches = Array.isArray(branches) ? branches : [];
        this.cdr.detectChanges();
      },
      error: () => (this.branches = []),
    });
    this.api.listStaff().subscribe({
      next: (staff) => {
        this.staff = Array.isArray(staff) ? staff : [];
        this.cdr.detectChanges();
      },
      error: () => (this.staff = []),
    });
  }

  private filters() {
    return {
      from: this.from || undefined,
      to: this.to || undefined,
      branchId: this.branchId || undefined,
      staffId: this.staffId || undefined,
      leadSource: this.leadSource.trim() || undefined,
      campaignCode: this.campaignCode.trim() || undefined,
      page: this.page,
      size: this.size,
    };
  }

  private asArray(value: any): TrialConversionReportRow[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.data)) return value.data;
    return [];
  }
}
