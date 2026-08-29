import { IsBoolean } from 'class-validator';

// Only `granted` is realistically mutable — resource/action/staff should be
// delete+recreate, not patched, so a resource:action pair never silently
// changes identity under an existing row.
export class UpdatePermissionDto {
  @IsBoolean()
  granted!: boolean;
}
