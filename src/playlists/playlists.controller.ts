import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe, HttpCode, HttpStatus } from '@nestjs/common';
import { PlaylistsService } from './playlists.service';
import { CreatePlaylistDto } from './dto/create-playlist.dto';
import { UpdatePlaylistDto } from './dto/update-playlist.dto';
import { UserId } from 'src/auth/user-id.decorator';

// All routes need a logged-in user; playlists are only visible/changeable by their owner.
@Controller('playlists')
export class PlaylistsController {
  constructor(private readonly playlistsService: PlaylistsService) {}

  @Post()
  create(@Body() createPlaylistDto: CreatePlaylistDto, @UserId() userId: number) {
    return this.playlistsService.create(createPlaylistDto, userId);
  }

  @Get('me')
  findMine(@UserId() userId: number) {
    return this.playlistsService.findByUserID(userId);
  }

  @Get(':id')
  findById(@Param('id', ParseIntPipe) id: number, @UserId() userId: number) {
    return this.playlistsService.findOwned(id, userId);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() updatePlaylistDto: UpdatePlaylistDto, @UserId() userId: number) {
    return this.playlistsService.update(id, updatePlaylistDto, userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number, @UserId() userId: number) {
    return this.playlistsService.remove(id, userId);
  }
}
