import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, UploadedFile, BadRequestException, HttpCode, HttpStatus, ParseIntPipe } from '@nestjs/common';
import { SongsService } from './songs.service';
import { UpdateSongDto } from './dto/update-song.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserId } from 'src/auth/user-id.decorator';

// All routes need a logged-in user; songs are only visible/changeable by their owner.
@Controller('songs')
export class SongsController {
  constructor(private readonly songsService: SongsService) {}

  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 100 * 1024 * 1024 } }))
  uploadFile(@UploadedFile() file: Express.Multer.File, @UserId() userId: number) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.songsService.create(file, userId);
  }

  @Get('me')
  findMine(@UserId() userId: number) {
    return this.songsService.findByUserID(userId);
  }

  @Get(':id')
  findByID(@Param('id', ParseIntPipe) id: number, @UserId() userId: number) {
    return this.songsService.findOwned(id, userId);
  }

  @Patch(':id')
  updateById(@Param('id', ParseIntPipe) id: number, @Body() updateSongDto: UpdateSongDto, @UserId() userId: number) {
    return this.songsService.update(id, updateSongDto, userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeById(@Param('id', ParseIntPipe) id: number, @UserId() userId: number) {
    return this.songsService.removeById(id, userId);
  }
}
