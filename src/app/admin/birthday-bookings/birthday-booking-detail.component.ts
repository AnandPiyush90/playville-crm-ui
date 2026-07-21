import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { BirthdayBookingApiService, BirthdayBookingCalendarItem, BirthdayInvoice } from './birthday-booking-api.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage } from '../../shared/form-validation';

@Component({ selector: 'app-birthday-booking-detail', standalone: true, imports: [CommonModule, RouterLink, LoadingSpinnerComponent], templateUrl: './birthday-booking-detail.component.html', styleUrls: ['./birthday-booking-detail.component.scss'] })
export class BirthdayBookingDetailComponent implements OnInit {
  booking?: BirthdayBookingCalendarItem; invoice?: BirthdayInvoice; loading = true; error = '';
  constructor(private route: ActivatedRoute, private api: BirthdayBookingApiService, private cdr: ChangeDetectorRef) {}
  ngOnInit() { this.load(); }
  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) { this.loading = false; this.error = 'Invalid birthday booking id.'; return; }
    this.api.getBooking(id).subscribe({
      next: booking => { this.booking = booking; this.loading = false; this.api.getInvoice(id).subscribe({ next: invoice => { this.invoice = invoice; this.cdr.detectChanges(); }, error: () => this.cdr.detectChanges() }); this.cdr.detectChanges(); },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'Unable to load birthday booking.'); this.cdr.detectChanges(); },
    });
  }
}
