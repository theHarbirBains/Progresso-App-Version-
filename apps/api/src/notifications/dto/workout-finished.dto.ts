import { IsUUID } from 'class-validator';

/** A workout of the caller's that just finished -- for their trainers to hear of. */
export class WorkoutFinishedDto {
  @IsUUID()
  workoutId!: string;
}
