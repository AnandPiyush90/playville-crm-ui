import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../auth.service';
import { CreateStaffRequest, CrmApiService, StaffDto } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage, controlError, optionalPhoneValidator } from '../../shared/form-validation';

@Component({
  selector: 'app-staff',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './staff.component.html',
  styleUrls: ['./staff.component.scss'],
})
export class StaffComponent implements OnInit {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  staff: StaffDto[] = [];
  loading = false;
  error = '';
  page = 0;
  pageSize = 10;
  canManageStaff = false;
  form = this.fb.group({
    fullName: ['', Validators.required],
    email: ['', Validators.email],
    phone: ['', optionalPhoneValidator],
    username: ['', [Validators.required, Validators.minLength(4)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    role: ['staff'],
  });

  constructor(private api: CrmApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.canManageStaff = ['admin', 'manager'].includes(this.auth.getUser()?.role?.toLowerCase() ?? '');
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();
    this.api.listStaff().subscribe({
      next: (rows: any) => {
        this.staff = this.asArray<StaffDto>(rows);
        this.loading = false;
        this.error = '';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || err?.message || 'Unable to load staff';
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  pagedStaff(): StaffDto[] {
    const start = this.page * this.pageSize;
    return this.staff.slice(start, start + this.pageSize);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.staff.length / this.pageSize));
  }

  previousPage() { if (this.page > 0) { this.page -= 1; this.cdr.detectChanges(); } }
  nextPage() { if (this.page < this.pageCount - 1) { this.page += 1; this.cdr.detectChanges(); } }

  private asArray<T>(value: any): T[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  create() {
    if (!this.canManageStaff) {
      const message = 'Only managers and admins can create staff.';
      this.error = message;
      this.toast.error(message);
      this.cdr.detectChanges();
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.detectChanges();
      return;
    }
    this.loading = true;
    this.cdr.detectChanges();
    this.api.createStaff(this.form.getRawValue() as CreateStaffRequest).pipe(finalize(() => {
      this.loading = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => {
        this.toast.success('Staff created');
        this.form.reset({ role: 'staff' });
        this.load();
      },
      error: (err) => {
        const message = apiErrorMessage(err, 'Unable to create staff');
        this.error = message;
        this.toast.error(message);
      },
    });
  }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }

  deactivate(row: StaffDto) {
    this.api.deactivateStaff(row.id).subscribe({
      next: () => {
        this.toast.success('Staff deactivated');
        this.load();
      },
      error: (err) => {
        this.toast.error(err?.message || 'Unable to deactivate staff');
        this.cdr.detectChanges();
      },
    });
  }
}
