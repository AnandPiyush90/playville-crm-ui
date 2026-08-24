import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BirthdayBookingApiService, BirthdayDecorationPackage } from './birthday-booking-api.service';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { ToastService } from '../../toast/toast.service';
import { finalize } from 'rxjs/operators';
import { apiErrorMessage, controlError } from '../../shared/form-validation';


@Component({
  selector: 'app-birthday-decoration-packages',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingSpinnerComponent],
  templateUrl: './birthday-decoration-packages.component.html',
  styleUrls: ['./birthday-decoration-packages.component.scss'],
})
export class BirthdayDecorationPackagesComponent implements OnInit {
  loading = true;
  saving = false;
  error = '';
  editing?: BirthdayDecorationPackage;
  packages: BirthdayDecorationPackage[] = [];

  form = new FormBuilder().group({
    packageCode: ['', [Validators.required, Validators.maxLength(50)]],
    packageName: ['', [Validators.required, Validators.maxLength(150)]],
    description: ['', Validators.maxLength(1000)],
    price: [0, [Validators.required, Validators.min(0)]],
    taxRate: [0, [Validators.required, Validators.min(0)]],
    active: [true],
  });

  constructor(private api: BirthdayBookingApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = '';
    this.api.listAllDecorationPackages().subscribe({
      next: packages => { this.packages = packages ?? []; this.loading = false; this.cdr.detectChanges(); },
      error: error => { this.loading = false; this.error = apiErrorMessage(error, 'Unable to load decoration packages.'); this.cdr.detectChanges(); },
    });
  }

  edit(pkg: BirthdayDecorationPackage) {
    this.editing = pkg;
    this.form.patchValue({ packageCode: pkg.packageCode, packageName: pkg.packageName, description: pkg.description ?? '', price: Number(pkg.price), taxRate: Number(pkg.taxRate), active: pkg.active });
  }

  reset() {
    this.editing = undefined;
    this.form.reset({ packageCode: '', packageName: '', description: '', price: 0, taxRate: 0, active: true });
  }

  save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue();
    const payload = { packageCode: value.packageCode!.trim(), packageName: value.packageName!.trim(), description: value.description?.trim() || undefined, price: String(value.price ?? 0), taxRate: String(value.taxRate ?? 0), active: value.active ?? true };
    this.saving = true;
    this.cdr.detectChanges();
    const request = this.editing ? this.api.updateDecorationPackage(this.editing.id, payload) : this.api.createDecorationPackage(payload);
    request.pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => { this.toast.success(this.editing ? 'Decoration package updated.' : 'Decoration package created.'); this.reset(); this.load(); },
      error: error => { this.error = apiErrorMessage(error, 'Unable to save decoration package.'); },
    });
  }

  deactivate(pkg: BirthdayDecorationPackage) {
    if (!pkg.active || !confirm(`Deactivate ${pkg.packageName}? It will no longer be selectable for new quotes.`)) return;
    this.saving = true;
    this.cdr.detectChanges();
    this.api.deactivateDecorationPackage(pkg.id).pipe(finalize(() => {
      this.saving = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => { this.toast.success('Decoration package deactivated.'); this.load(); },
      error: error => { this.error = apiErrorMessage(error, 'Unable to deactivate decoration package.'); },
    });
  }

  fieldError(name: string, label: string) { return controlError(this.form.get(name), label); }
}
