import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { AdminComponent } from './admin/admin.component';
import { CustomersListComponent } from './admin/customers/customers-list/customers-list.component';
import { CustomerOnboardComponent } from './admin/customers/customer-onboard/customer-onboard.component';
import { CustomerViewComponent } from './admin/customers/customer-view/customer-view.component';
import { CustomerEditComponent } from './admin/customers/customer-edit/customer-edit.component';
import { KidsListComponent } from './admin/kids/kids-list/kids-list.component';
import { CheckinComponent } from './admin/checkin/checkin.component';
import { PackagesComponent } from './admin/packages/packages.component';
import { PurchasesComponent } from './admin/purchases/purchases.component';
import { BranchesComponent } from './admin/branches/branches.component';
import { StaffComponent } from './admin/staff/staff.component';
import { BookingsComponent } from './admin/bookings/bookings.component';
import { EnquiriesComponent } from './admin/enquiries/enquiries.component';
import { TrialReportsComponent } from './admin/trial-reports/trial-reports.component';
import { InvoiceWorkspaceComponent } from './admin/invoices/invoice-workspace.component';
import { InvoiceListComponent } from './admin/invoices/invoice-list.component';
import { InvoiceDetailComponent } from './admin/invoices/invoice-detail.component';
import { InventoryListComponent } from './admin/inventory/inventory-list.component';
import { BirthdayQuoteWorkspaceComponent } from './admin/birthday-bookings/birthday-quote-workspace.component';
import { BirthdayCalendarComponent } from './admin/birthday-bookings/birthday-calendar.component';
import { BirthdayBookingDetailComponent } from './admin/birthday-bookings/birthday-booking-detail.component';
import { BirthdayPolicyComponent } from './admin/birthday-bookings/birthday-policy.component';
import { BirthdayDecorationPackagesComponent } from './admin/birthday-bookings/birthday-decoration-packages.component';
import { BirthdayCatalogSettingsComponent } from './admin/birthday-bookings/birthday-catalog-settings.component';
import { AuditReportComponent } from './admin/audit/audit-report.component';
import { EmailTemplatesComponent } from './admin/email-templates/email-templates.component';
import { EmailSettingsComponent } from './admin/email-settings/email-settings.component';
import { EmailDeliveriesComponent } from './admin/email-deliveries/email-deliveries.component';
import { DisclaimerTemplatesComponent } from './admin/disclaimer-templates/disclaimer-templates.component';
import { DisclaimerDashboardComponent } from './admin/disclaimer-dashboard/disclaimer-dashboard.component';
import { PublicDisclaimerComponent } from './public/public-disclaimer.component';
import { authGuard } from './auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: LoginComponent },
  { path: 'reset-password', loadComponent: () => import('./reset-password/reset-password.component').then((m) => m.ResetPasswordComponent) },
  { path: 'public/disclaimer/:token', component: PublicDisclaimerComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard] },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'customers' },
      { path: 'customers', component: CustomersListComponent },
      { path: 'customers/new', component: CustomerOnboardComponent },
      { path: 'customers/:id', component: CustomerViewComponent },
      { path: 'customers/:id/edit', component: CustomerEditComponent },
      { path: 'kids', component: KidsListComponent },
      { path: 'packages', component: PackagesComponent },
      { path: 'purchases', component: PurchasesComponent },
      { path: 'branches', component: BranchesComponent },
      { path: 'disclaimer-templates', component: DisclaimerTemplatesComponent },
      { path: 'disclaimer-dashboard', component: DisclaimerDashboardComponent },
      { path: 'email-settings', component: EmailSettingsComponent },
      { path: 'email-templates', component: EmailTemplatesComponent },
      { path: 'email-deliveries', component: EmailDeliveriesComponent },
      { path: 'staff', component: StaffComponent },
      { path: 'bookings', component: BookingsComponent },
      { path: 'birthday-bookings/new', component: BirthdayQuoteWorkspaceComponent },
      { path: 'birthday-bookings', component: BirthdayCalendarComponent },
      { path: 'birthday-enquiries-calendar', component: BirthdayCalendarComponent, data: { enquiryOnly: true } },
      { path: 'birthday-bookings/:id', component: BirthdayBookingDetailComponent },
      { path: 'birthday-booking-policy', component: BirthdayPolicyComponent },
      { path: 'birthday-decoration-packages', component: BirthdayDecorationPackagesComponent },
      { path: 'birthday-offerings', component: BirthdayCatalogSettingsComponent },
      { path: 'enquiries', component: EnquiriesComponent },
      { path: 'trial-reports', component: TrialReportsComponent },
      { path: 'checkin', component: CheckinComponent },
      { path: 'invoices/new', component: InvoiceWorkspaceComponent },
      { path: 'invoices', component: InvoiceListComponent },
      { path: 'invoices/:id', component: InvoiceDetailComponent },
      { path: 'inventory', component: InventoryListComponent },
      { path: 'audit-report', component: AuditReportComponent },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
