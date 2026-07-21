import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { AuditApiService, AuditLogRow } from './audit-api.service';

@Component({ selector: 'app-audit-report', standalone: true, imports: [CommonModule, FormsModule, LoadingSpinnerComponent], templateUrl: './audit-report.component.html', styleUrls: ['./audit-report.component.scss'] })
export class AuditReportComponent implements OnInit {
  rows: AuditLogRow[] = []; loading = false; error = ''; page = 0; size = 25; total = 0; totalPages = 0;
  from = ''; to = ''; action = ''; resource = ''; outcome = ''; search = '';
  readonly actions = ['CREATE','UPDATE','DELETE','REACTIVATE','CHECKOUT','FINALIZE','PAYMENT','RETURN','SHARE','CANCEL','DISPATCH','RECEIVE'];
  readonly resources = ['CUSTOMERS','KIDS','CHECKINS','PURCHASES','INVOICES','INVENTORY','PRODUCTS','PRODUCT_CATEGORIES','SUPPLIERS','TRANSFERS','BIRTHDAY_BOOKINGS','BIRTHDAY_DECORATION_PACKAGES','BRANCHES','STAFF'];
  constructor(private api: AuditApiService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { const now = new Date(); this.to = this.date(now); this.from = this.date(new Date(now.getFullYear(), now.getMonth(), 1)); this.load(); }
  load(reset = true) { if (reset) this.page = 0; this.loading = true; this.error = ''; this.api.search({ from: this.from ? `${this.from}T00:00:00` : undefined, to: this.to ? `${this.to}T23:59:59.999999` : undefined, action: this.action, resource: this.resource, outcome: this.outcome, search: this.search.trim(), page: this.page, size: this.size }).subscribe({ next: result => { this.rows = result?.content ?? []; this.total = result?.totalElements ?? this.rows.length; this.totalPages = result?.totalPages ?? 1; this.loading = false; this.cdr.detectChanges(); }, error: e => { this.rows = []; this.loading = false; this.error = e?.error?.message || 'Unable to load the audit report.'; this.cdr.detectChanges(); } }); }
  previous() { if (this.page > 0) { this.page--; this.load(false); } } next() { if (this.page + 1 < this.totalPages) { this.page++; this.load(false); } }
  reset() { this.action = ''; this.resource = ''; this.outcome = ''; this.search = ''; const now = new Date(); this.to = this.date(now); this.from = this.date(new Date(now.getFullYear(), now.getMonth(), 1)); this.load(); }
  exportCsv() { const values = [['Date','Staff','Role','Branch','Action','Resource','Resource ID','Outcome','IP','Description','Correlation ID'], ...this.rows.map(r => [r.occurredAt,r.actorName || r.actorUsername || '',r.actorRole || '',r.branchCode || '',r.actionType,r.resourceType,r.resourceId || '',r.outcome,r.ipAddress || '',r.description,r.correlationId])]; const csv = values.map(row => row.map(value => `"${String(value).replaceAll('"','""')}"`).join(',')).join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const link = document.createElement('a'); link.href = url; link.download = `playville-audit-${this.from}-${this.to}.csv`; link.click(); URL.revokeObjectURL(url); }
  print() { window.print(); }
  metadata(row: AuditLogRow) { try { return row.metadataJson ? JSON.stringify(JSON.parse(row.metadataJson), null, 2) : ''; } catch { return row.metadataJson || ''; } }
  private date(value: Date) { return value.toISOString().slice(0, 10); }
}
