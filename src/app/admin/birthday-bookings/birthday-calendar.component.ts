import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BirthdayBookingApiService, BirthdayBookingCalendarItem, BirthdayInvoice } from './birthday-booking-api.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { ToastService } from '../../toast/toast.service';
import { apiErrorMessage } from '../../shared/form-validation';

@Component({
  selector: 'app-birthday-calendar', standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingSpinnerComponent],
  templateUrl: './birthday-calendar.component.html', styleUrls: ['./birthday-calendar.component.scss'],
})
export class BirthdayCalendarComponent implements OnInit {
  from = this.isoDate(new Date());
  to = this.isoDate(new Date(Date.now() + 6 * 86400000));
  loading = true; saving = false; error = '';
  bookings: BirthdayBookingCalendarItem[] = [];
  statusFilter: 'ALL' | 'Enquiry' | 'Confirmed' | 'Completed' | 'Cancelled' = 'ALL';
  searchTerm = '';
  enquiryOnly = false;
  selected?: BirthdayBookingCalendarItem;
  invoice?: BirthdayInvoice;
  paymentAmount = ''; paymentMode: 'CASH' | 'UPI' | 'CARD' | 'ONLINE' = 'UPI'; paymentReference = '';
  actualKids?: number; actualAdults?: number; actualExtraMinutes = 0; completionNotes = '';
  rescheduleDate = ''; rescheduleStart = '';

  constructor(private api: BirthdayBookingApiService, private toast: ToastService, private cdr: ChangeDetectorRef, private route: ActivatedRoute) {}
  ngOnInit() { this.enquiryOnly = this.route.snapshot.data['enquiryOnly'] === true; if (this.enquiryOnly) this.statusFilter = 'Enquiry'; this.load(); }
  load() { this.loading = true; this.error = ''; this.api.listBookings(this.from, this.to).subscribe({ next: bookings => { this.bookings = bookings; this.loading = false; this.cdr.detectChanges(); }, error: e => { this.loading = false; this.error = apiErrorMessage(e, 'Unable to load birthday calendar.'); this.cdr.detectChanges(); } }); }
  select(booking: BirthdayBookingCalendarItem) { this.selected = booking; this.invoice = undefined; this.paymentAmount = booking.balanceDue ?? ''; this.actualKids = booking.actualKids; this.actualAdults = booking.actualAdults; this.actualExtraMinutes = booking.actualExtraMinutes ?? 0; this.completionNotes = booking.completionNotes ?? ''; this.rescheduleDate = booking.partyDate; this.rescheduleStart = booking.partySlotStart; this.api.getInvoice(booking.id).subscribe({ next: invoice => { this.invoice = invoice; this.paymentAmount = invoice.balanceDue; this.cdr.detectChanges(); }, error: () => this.cdr.detectChanges() }); }
  issueInvoice() { if (!this.selected) return; this.saving = true; this.api.issueInvoice(this.selected.id).subscribe({ next: invoice => { this.invoice = invoice; this.paymentAmount = invoice.balanceDue; this.saving = false; this.toast.success(`Invoice ${invoice.invoiceNumber} is ready.`); this.cdr.detectChanges(); }, error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to issue invoice.'); this.cdr.detectChanges(); } }); }
  recordPayment() { if (!this.selected || !this.paymentAmount || Number(this.paymentAmount) <= 0) return; this.saving = true; this.api.recordPayment(this.selected.id, { paymentMode: this.paymentMode, amount: this.paymentAmount, providerReference: this.paymentReference || undefined }).subscribe({ next: invoice => { this.invoice = invoice; this.paymentAmount = invoice.balanceDue; this.paymentReference = ''; this.saving = false; this.toast.success('Payment recorded.'); this.load(); this.cdr.detectChanges(); }, error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to record payment.'); this.cdr.detectChanges(); } }); }
  updateStatus(status: 'Enquiry' | 'Confirmed' | 'Completed' | 'Cancelled') {
    if (!this.selected || (status === 'Cancelled' && !window.confirm('Cancel this birthday booking? Its slot will become available again.'))) return;
    this.saving = true;
    this.api.updateStatus(this.selected.id, status).subscribe({
      next: booking => { this.selected = booking; this.saving = false; this.toast.success(`Booking marked ${status}.`); this.load(); this.cdr.detectChanges(); },
      error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to update booking status.'); this.cdr.detectChanges(); },
    });
  }
  complete() {
    if (!this.selected || !window.confirm('Record actual attendance and mark this birthday booking completed?')) return;
    this.saving = true;
    this.api.complete(this.selected.id, { actualKids: this.actualKids, actualAdults: this.actualAdults, actualExtraMinutes: this.actualExtraMinutes, completionNotes: this.completionNotes || undefined }).subscribe({
      next: booking => { this.selected = booking; this.saving = false; this.toast.success('Birthday completion recorded.'); this.load(); this.cdr.detectChanges(); },
      error: error => { this.saving = false; this.error = apiErrorMessage(error, 'Unable to record birthday completion.'); this.cdr.detectChanges(); },
    });
  }
  reschedule() {
    if (!this.selected || !this.rescheduleDate || !this.rescheduleStart) return;
    this.saving = true;
    this.api.reschedule(this.selected.id, this.rescheduleDate, this.rescheduleStart).subscribe({
      next: booking => { this.selected = booking; this.saving = false; this.toast.success('Birthday booking rescheduled.'); this.load(); this.cdr.detectChanges(); },
      error: error => { this.saving = false; this.error = apiErrorMessage(error, 'Unable to reschedule birthday booking.'); this.cdr.detectChanges(); },
    });
  }
  downloadInvoice() {
    if (!this.invoice) return;
    this.api.downloadInvoiceDocument(this.invoice.id).subscribe({
      next: (blob) => this.saveDocument(blob, `playville-invoice-${this.invoice?.invoiceNumber ?? this.invoice?.id}.html`),
      error: (error) => { this.error = apiErrorMessage(error, 'Unable to download the invoice document.'); this.cdr.detectChanges(); },
    });
  }
  openInvoice() { this.downloadInvoice(); }
  shareInvoice() {
    if (!this.invoice) return;
    const invoice = this.invoice;
    const name = `playville-invoice-${invoice.invoiceNumber ?? invoice.id}.html`;
    this.api.downloadInvoiceDocument(invoice.id).subscribe({
      next: async (blob) => {
        const file = new File([blob], name, { type: blob.type || 'text/html' });
        try {
          if (navigator.canShare?.({ files: [file] })) { await navigator.share({ title: `PlayVille invoice ${invoice.invoiceNumber}`, files: [file] }); return; }
          this.saveDocument(blob, name); this.toast.success('Invoice downloaded. Attach it to your preferred sharing channel.');
        } catch { /* Closing the native share sheet is not an error. */ }
      },
      error: (error) => { this.error = apiErrorMessage(error, 'Unable to prepare the invoice for sharing.'); this.cdr.detectChanges(); },
    });
  }
  get visibleBookings() {
    const term = this.searchTerm.trim().toLowerCase();
    return this.bookings.filter((booking) => ((this.enquiryOnly && booking.status === 'Enquiry') || (!this.enquiryOnly && (this.statusFilter === 'ALL' || booking.status === this.statusFilter)))
      && (!term || [booking.parentName, booking.kidName, booking.partyDate, booking.status].some((value) => value?.toLowerCase().includes(term))));
  }
  get visibleBookingDays() {
    const groups = new Map<string, BirthdayBookingCalendarItem[]>();
    this.visibleBookings.forEach((booking) => groups.set(booking.partyDate, [...(groups.get(booking.partyDate) ?? []), booking]));
    return [...groups.entries()].map(([date, bookings]) => ({ date, bookings }));
  }
  get enquiries() { return this.bookings.filter((booking) => booking.status === 'Enquiry').length; }
  get confirmed() { return this.bookings.filter((booking) => booking.status === 'Confirmed').length; }
  get activeReservations() { return this.bookings.filter((booking) => booking.status !== 'Cancelled' && booking.status !== 'Completed').length; }
  get outstandingBalance() { return this.bookings.filter((booking) => booking.status !== 'Cancelled').reduce((total, booking) => total + Number(booking.balanceDue || 0), 0); }
  exportSchedule() {
    const headers = ['Date', 'Start', 'End', 'Child', 'Parent', 'Status', 'Total', 'Pending', 'Cake', 'Event brief'];
    const rows = this.visibleBookings.map((booking) => [booking.partyDate, booking.partySlotStart, booking.partySlotEnd, booking.kidName, booking.parentName, booking.status, booking.totalAmount, booking.balanceDue, booking.cakeOption, booking.notes]);
    const csv = [headers, ...rows].map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    this.saveDocument(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `playville-birthday-schedule-${this.from}-to-${this.to}.csv`);
  }
  private saveDocument(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url); }
  private isoDate(date: Date) { return date.toISOString().slice(0, 10); }
}
