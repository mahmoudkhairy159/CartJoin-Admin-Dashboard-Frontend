import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';
import { VendorDocument } from '@domain/models/vendor-document.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorDocumentsApiService } from '../../services/vendor-documents-api.service';
import { VENDOR_DOCUMENT_FILE_MAX_BYTES } from '../../models/vendor-document-payload.model';
import {
  VendorDocumentDialogComponent,
  VendorDocumentDialogData,
} from './vendor-document-dialog.component';

describe('VendorDocumentDialogComponent', () => {
  let fixture: ComponentFixture<VendorDocumentDialogComponent>;
  let documentsApi: { create: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let data: VendorDocumentDialogData;

  beforeEach(() => {
    documentsApi = { create: vi.fn(() => of(undefined)), update: vi.fn(() => of(undefined)) };
    dialogRef = { close: vi.fn() };
    toast = { success: vi.fn(), error: vi.fn() };
    data = { vendorId: 7, vendorName: 'Acme', document: null };
  });

  async function create(): Promise<void> {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorDocumentDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorDocumentsApiService, useValue: documentsApi },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: ToastService, useValue: toast },
          { provide: MAT_DIALOG_DATA, useValue: data },
        ],
      })
      .compileComponents();

    signInWith(['vendor-documents.create', 'vendor-documents.update', 'vendor-documents.approve']);
    fixture = TestBed.createComponent(VendorDocumentDialogComponent);
    fixture.detectChanges();
  }

  it('requires a type and a file before it will create', async () => {
    await create();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.formError()).toBe('vendorDocuments.file.required');
    expect(documentsApi.create).not.toHaveBeenCalled();
  });

  it('creates with the fixed vendor, the chosen type and the picked file', async () => {
    await create();
    fixture.componentInstance.form.controls.type.setValue(VendorDocumentType.TRADE_LICENSE);
    pickFile(file('licence.pdf', 'application/pdf'));

    fixture.componentInstance.submit();

    const payload = documentsApi.create.mock.calls[0]?.[0];
    expect(payload.vendor_id).toBe(7);
    expect(payload.type).toBe(VendorDocumentType.TRADE_LICENSE);
    expect(payload.path).toBeInstanceOf(File);
    expect(toast.success).toHaveBeenCalledWith('vendorDocuments.dialog.created');
    expect(dialogRef.close).toHaveBeenCalledWith(true);
  });

  it('omits status on create so the column default of pending wins', async () => {
    await create();
    fixture.componentInstance.form.controls.type.setValue(VendorDocumentType.OTHER);
    pickFile(file('doc.pdf', 'application/pdf'));

    fixture.componentInstance.submit();

    expect(documentsApi.create.mock.calls[0]?.[0]).not.toHaveProperty('status');
  });

  it('rejects a file whose type is outside the accepted set, before any request', async () => {
    await create();
    fixture.componentInstance.form.controls.type.setValue(VendorDocumentType.OTHER);
    pickFile(file('notes.txt', 'text/plain'));

    expect(fixture.componentInstance.fileError()).toBe('vendorDocuments.file.invalidType');
    fixture.componentInstance.submit();
    expect(documentsApi.create).not.toHaveBeenCalled();
  });

  it('rejects an oversized file before any request', async () => {
    await create();
    fixture.componentInstance.form.controls.type.setValue(VendorDocumentType.OTHER);
    pickFile(fileOfSize(VENDOR_DOCUMENT_FILE_MAX_BYTES + 1));

    expect(fixture.componentInstance.fileError()).toBe('vendorDocuments.file.tooLarge');
    expect(documentsApi.create).not.toHaveBeenCalled();
  });

  it('hides the status control from an operator who cannot review', async () => {
    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [VendorDocumentDialogComponent],
        providers: [
          provideNoopAnimations(),
          provideTranslateStub(),
          { provide: VendorDocumentsApiService, useValue: documentsApi },
          { provide: MatDialogRef, useValue: dialogRef },
          { provide: ToastService, useValue: toast },
          { provide: MAT_DIALOG_DATA, useValue: data },
        ],
      })
      .compileComponents();
    signInWith(['vendor-documents.create']);
    fixture = TestBed.createComponent(VendorDocumentDialogComponent);
    fixture.detectChanges();

    expect(query('[data-testid="vendor-document-status"]')).toBeNull();
  });

  describe('edit', () => {
    beforeEach(() => {
      data = { vendorId: 7, vendorName: 'Acme', document: existingDocument() };
    });

    it('pre-fills type while leaving review status explicitly unselected', async () => {
      await create();

      expect(fixture.componentInstance.form.controls.type.value).toBe(
        VendorDocumentType.TAX_CERTIFICATE,
      );
      expect(fixture.componentInstance.form.controls.status.value).toBe('unchanged');
    });

    it('updates without a file, which leaves the stored one in place', async () => {
      await create();

      fixture.componentInstance.submit();

      const payload = documentsApi.update.mock.calls[0]?.[1];
      expect(documentsApi.update.mock.calls[0]?.[0]).toBe(4);
      expect(payload).not.toHaveProperty('path');
      expect(payload).not.toHaveProperty('status');
      expect(toast.success).toHaveBeenCalledWith('vendorDocuments.dialog.updated');
    });

    it('sends clearing a recorded expiry explicitly without reusing an old approval', async () => {
      data.document = {
        ...existingDocument(),
        status: VendorDocumentStatus.APPROVED,
        expires_on: '2027-01-01',
      };
      await create();
      fixture.componentInstance.form.controls.expires_on.setValue('');
      fixture.componentInstance.submit();
      const payload = documentsApi.update.mock.calls[0]?.[1];
      expect(payload.expires_on).toBeNull();
      expect(payload).not.toHaveProperty('status');
    });

    it('attaches a replacement file when one is picked', async () => {
      await create();
      pickFile(file('new.png', 'image/png'));

      fixture.componentInstance.submit();

      expect(documentsApi.update.mock.calls[0]?.[1].path).toBeInstanceOf(File);
    });

    it('maps a 422 on the server-side file field onto the form summary', async () => {
      await create();
      documentsApi.update.mockReturnValueOnce(
        throwError(() => ({
          statusCode: 422,
          message: 'invalid',
          errors: { path: ['The path must be a file of type: pdf.'] },
        })),
      );

      fixture.componentInstance.submit();

      // `path` has no control of its own, so it is aliased onto `type`.
      expect(fixture.componentInstance.form.controls.type.hasError('api')).toBe(true);
      expect(dialogRef.close).not.toHaveBeenCalledWith(true);
    });

    it('leaves the dialog open when the write fails', async () => {
      await create();
      documentsApi.update.mockReturnValueOnce(
        throwError(() => ({ statusCode: 500, message: 'errors.server' })),
      );

      fixture.componentInstance.submit();

      expect(dialogRef.close).not.toHaveBeenCalled();
      expect(fixture.componentInstance.formError()).toBe('errors.server');
    });
  });

  it('closes with false when dismissed, so the caller does not reload', async () => {
    await create();

    fixture.componentInstance.close();

    expect(dialogRef.close).toHaveBeenCalledWith(false);
  });

  function pickFile(picked: File): void {
    fixture.componentInstance.onFileSelected({
      target: { files: [picked] },
    } as unknown as Event);
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});

function existingDocument(): VendorDocument {
  return {
    id: 4,
    vendor_id: 7,
    type: VendorDocumentType.TAX_CERTIFICATE,
    status: VendorDocumentStatus.PENDING,
    path: 'vendor-documents/4.pdf',
    url: 'https://cdn.example/vendor-documents/4.pdf',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}

function file(name: string, type: string): File {
  return new File(['x'], name, { type });
}

function fileOfSize(bytes: number): File {
  const created = new File(['x'], 'big.pdf', { type: 'application/pdf' });
  Object.defineProperty(created, 'size', { value: bytes });
  return created;
}
