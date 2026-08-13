import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';
import { ToastService } from '../../toast/toast.service';
import { EmailSettingsApiService, NotificationDelivery } from '../email-settings/email-settings-api.service';

@Component({ selector: 'app-email-deliveries', standalone: true, imports: [CommonModule, ReactiveFormsModule, RouterModule, LoadingSpinnerComponent], templateUrl: './email-deliveries.component.html', styleUrls: ['./email-deliveries.component.scss'] })
export class EmailDeliveriesComponent implements OnInit {
  private fb = inject(FormBuilder);
  rows: NotificationDelivery[] = []; loading = true; error = ''; retryingId?: number;
  filters = this.fb.group({ search: [''], status: ['ALL'], purpose: ['ALL'] });
  constructor(private api: EmailSettingsApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.load(); }
  load() { this.loading = true; this.error = ''; this.api.deliveries().subscribe({ next: rows => { this.rows = Array.isArray(rows) ? rows : []; this.loading = false; this.cdr.detectChanges(); }, error: err => { this.loading = false; this.error = apiErrorMessage(err, 'Unable to load email delivery history.'); this.cdr.detectChanges(); } }); }
  filtered() { const { search, status, purpose } = this.filters.getRawValue(); const query = (search || '').trim().toLowerCase(); return this.rows.filter(row => (status === 'ALL' || row.status === status) && (purpose === 'ALL' || row.purpose === purpose) && (!query || `${row.destination} ${row.referenceType || ''} ${row.referenceId || ''}`.toLowerCase().includes(query))); }
  count(status: string) { return this.rows.filter(row => row.status === status).length; }
  retry(row: NotificationDelivery) { if (this.retryingId) return; this.retryingId = row.id; this.api.retry(row.id).pipe(finalize(() => { this.retryingId = undefined; this.cdr.detectChanges(); })).subscribe({ next: updated => { this.rows = this.rows.map(item => item.id === updated.id ? updated : item); this.toast.success('Email queued for retry.'); }, error: err => this.toast.error(apiErrorMessage(err, 'Unable to retry this email.')) }); }
  purposeLabel(value: string) { return ({ INVOICE: 'Invoice', DISCLAIMER_SIGNING: 'Disclaimer consent' } as Record<string,string>)[value] || value.replaceAll('_', ' '); }
  reference(row: NotificationDelivery) { return row.referenceType ? `${row.referenceType.replaceAll('_',' ')}${row.referenceId ? ' #' + row.referenceId : ''}` : 'System'; }
  track(_: number, row: NotificationDelivery) { return row.id; }
}
