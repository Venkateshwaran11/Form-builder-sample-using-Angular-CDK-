import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { EditUserDialogComponent } from './edit-user-dialog.component';
import { UserListItem } from '../user-list.service';

describe('EditUserDialogComponent bio Unicode limit', () => {
  let component: EditUserDialogComponent;
  let fixture: ComponentFixture<EditUserDialogComponent>;

  const user: UserListItem = {
    _id: '1',
    username: 'Test User',
    email: 'test@example.com',
    role: 'user',
    department: '',
    designation: '',
    phone: '',
    bio: '',
    isActive: true
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditUserDialogComponent, NoopAnimationsModule],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { user } },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(EditUserDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('accepts normal text within the limit', () => {
    component.form.controls.bio.setValue('normal text');
    expect(component.form.controls.bio.valid).toBeTrue();
  });

  it('counts emoji as Unicode code points', () => {
    component.form.controls.bio.setValue('😀'.repeat(500));
    expect(component.bioCharacterCount).toBe(500);
    expect(component.form.controls.bio.valid).toBeTrue();
  });

  it('accepts 500 characters and rejects 501 characters', () => {
    component.form.controls.bio.setValue('a'.repeat(500));
    expect(component.form.controls.bio.valid).toBeTrue();

    component.form.controls.bio.setValue('a'.repeat(501));
    expect(component.form.controls.bio.hasError('maxlength')).toBeTrue();
  });

  it('accepts 500 emoji and rejects 501 emoji', () => {
    component.form.controls.bio.setValue('😀'.repeat(500));
    expect(component.form.controls.bio.valid).toBeTrue();

    component.form.controls.bio.setValue('😀'.repeat(501));
    expect(component.form.controls.bio.hasError('maxlength')).toBeTrue();
  });

  it('leaves empty bio unchanged', () => {
    component.form.controls.bio.setValue('');
    expect(component.form.controls.bio.valid).toBeTrue();
    expect(component.bioCharacterCount).toBe(0);
  });
});
