import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { loginAuthDto } from './logIn-auth.dto';
import { Public } from './public.decorator';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { GoogleCompleteSignupDto } from './dto/google-complete.signup.dto';
import { signupAuthDto } from './signup-auth.dto';
import { UserId } from './user-id.decorator';

// Every endpoint returns { access_token, refresh_token }.
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  signIn(@Body() dto: loginAuthDto) {
    return this.authService.signIn(dto.email, dto.password);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('signup')
  signup(@Body() dto: signupAuthDto) {
    return this.authService.signUp(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refreshToken(@Body('refresh_token') token: string) {
    return this.authService.refresh(token);
  }

  // Revokes the stored refresh token so it can't be used after sign-out.
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  logout(@UserId() userId: number) {
    return this.authService.logout(userId);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('google/login')
  handleGoogle(@Body() dto: GoogleAuthDto) {
    return this.authService.handleGoogle(dto);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('google/signup')
  completeSignup(@Body() dto: GoogleCompleteSignupDto) {
    return this.authService.completeGoogleSignup(dto);
  }
}
