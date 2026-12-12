import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { UserService } from 'src/user/user.service';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';

// Refresh tokens are long random-ish JWTs, so a fast hash is right here.
// (bcrypt is wrong for them: it ignores input past 72 bytes, and every JWT for a user
// shares its first 72 bytes, so any old token would match.)
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenMatches = (token: string, hash: string) => {
    const a = Buffer.from(hashToken(token));
    const b = Buffer.from(hash);
    return a.length === b.length && timingSafeEqual(a, b);
};
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { GoogleAuthDto } from './dto/google-auth.dto';
import { GoogleCompleteSignupDto } from './dto/google-complete.signup.dto';
import { OAuth2Client } from 'google-auth-library';
import { signupAuthDto } from './signup-auth.dto';

@Injectable()
export class AuthService {
    constructor (
        private userService : UserService,
        private jwtService: JwtService,
        private configService: ConfigService,
        private oauthClient: OAuth2Client
    ){}

    // ✅ Helper method to create access tokens with proper expiration
    private createAccessToken(user: any): string {
        return this.jwtService.sign(
            { sub: user.id, email: user.email },
            {
                expiresIn: this.configService.get<string>('JWT_EXPIRATION') || '1h',
            }
        );
    }

    // ✅ Helper method to create refresh tokens with proper expiration
    private createRefreshToken(user: any): string {
        return this.jwtService.sign(
            { sub: user.id, email: user.email },
            {
                secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
                expiresIn: this.configService.get<string>('JWT_REFRESH_EXPIRATION') || '15d',
                jwtid: randomUUID(), // unique per token, so rotation always invalidates the previous one
            }
        );
    }

    async signIn(email : string , Password : string): Promise<{ access_token: string , refresh_token: string }>{
        // Same message for unknown email and wrong password, so emails can't be probed.
        const user = await this.userService.findByEmailWithPassword(email);
        if (!user || !(await bcrypt.compare(Password, user.password))) {
            throw new UnauthorizedException('Invalid email or password');
        }
        return this.issueTokens(user);
    }

    // Creates both tokens and stores the refresh token's hash (one valid refresh token per user).
    private async issueTokens(user: { id: number; email: string }) {
        const access_token = this.createAccessToken(user);
        const refresh_token = this.createRefreshToken(user);
        await this.userService.updateRefreshToken(user.id, hashToken(refresh_token));
        return { access_token, refresh_token };
    }

    async logout(userId: number) {
        await this.userService.updateRefreshToken(userId, null);
    }

    // Verifies a Google ID token and returns its payload; rejects unverified emails.
    private async verifyGoogleToken(token: string) {
        let payload;
        try {
            const ticket = await this.oauthClient.verifyIdToken({
                idToken: token,
                audience: this.configService.get<string>('GOOGLE_CLIENT_ID'),
            });
            payload = ticket.getPayload();
        } catch {
            throw new UnauthorizedException('Invalid Google token');
        }
        if (!payload?.email || !payload.email_verified) {
            throw new UnauthorizedException('Google account email is not verified');
        }
        return payload;
    }

    async signUp(dto: signupAuthDto): Promise<{ access_token: string , refresh_token: string }>{
        const existing = await this.userService.findByEmail(dto.email);
        if (existing) throw new BadRequestException('User already exists');

        const user = await this.userService.create({
            email: dto.email,
            name: dto.name,
            password: dto.password,
            profilePic : dto.profilePic
        });

        return this.issueTokens(user);
    }

    // Refresh with rotation: the old refresh token stops working once used.
    async refresh(token: string): Promise<{ access_token: string, refresh_token: string }> {
        let payload;
        try {
            payload = this.jwtService.verify(token, {
                secret: this.configService.get('JWT_REFRESH_SECRET'),
            });
        } catch {
            throw new UnauthorizedException('Invalid refresh token');
        }

        const user = await this.userService.findByIdWithRefreshToken(payload.sub);
        if (!user?.refreshToken || !tokenMatches(token, user.refreshToken)) {
            throw new UnauthorizedException('Invalid refresh token');
        }
        return this.issueTokens(user);
    }

    async handleGoogle(dto: GoogleAuthDto): Promise<{ access_token: string, refresh_token: string }> {
        const payload = await this.verifyGoogleToken(dto.token);
        const user = await this.userService.findByEmail(payload.email);
        if (!user) {
            throw new UnauthorizedException('User does not exist');
        }
        return this.issueTokens(user);
    }

    async completeGoogleSignup(dto: GoogleCompleteSignupDto): Promise<{ access_token: string, refresh_token: string }> {
        const payload = await this.verifyGoogleToken(dto.token);
        if (await this.userService.findByEmail(payload.email)) {
            throw new BadRequestException('User already exists');
        }

        const user = await this.userService.create({
            email: payload.email,
            googleId: payload.sub,
            name: dto.name,
            password: dto.password,
            profilePic: payload.picture,
        });
        return this.issueTokens(user);
    }
}
