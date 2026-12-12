import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class GoogleCompleteSignupDto {

  @IsString()
  token: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @MinLength(6)
  password: string;
}
