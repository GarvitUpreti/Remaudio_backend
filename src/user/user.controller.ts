import { Controller, Get, Body, Patch } from '@nestjs/common';
import { UserService } from './user.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserId } from 'src/auth/user-id.decorator';

// Users can only read and change their own account; the id comes from the JWT.
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('me')
  getMe(@UserId() userId: number) {
    return this.userService.getProfile(userId);
  }

  @Patch('me')
  updateMe(@UserId() userId: number, @Body() updateUserDto: UpdateUserDto) {
    return this.userService.update(userId, updateUserDto);
  }
}
