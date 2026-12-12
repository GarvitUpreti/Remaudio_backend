import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CreatePlaylistDto } from './dto/create-playlist.dto';
import { UpdatePlaylistDto } from './dto/update-playlist.dto';
import { Playlist } from './entities/playlist.entity';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Song } from '../songs/entities/song.entity';

@Injectable()
export class PlaylistsService {
  constructor(
    @InjectRepository(Playlist)
    private readonly playlistRepository: Repository<Playlist>,
    @InjectRepository(Song)
    private readonly songRepository: Repository<Song>,
  ) {}

  async create(createPlaylistDto: CreatePlaylistDto, userId: number) {
    const playlist = this.playlistRepository.create({
      name: createPlaylistDto.name,
      user: { id: userId },
      songs: [],
    });
    const saved = await this.playlistRepository.save(playlist);
    delete saved.user;
    return saved;
  }

  findByUserID(userId: number) {
    return this.playlistRepository.find({ where: { user: { id: userId } }, relations: ['songs'] });
  }

  // The playlist (with songs) if it exists and belongs to userId; 404 / 403 otherwise.
  async findOwned(id: number, userId: number) {
    const playlist = await this.playlistRepository.findOne({ where: { id }, relations: ['songs', 'user'] });
    if (!playlist) throw new NotFoundException(`Playlist with ID ${id} not found`);
    if (playlist.user?.id !== userId) throw new ForbiddenException('You can only change your own playlists');
    delete playlist.user;
    return playlist;
  }

  async update(id: number, dto: UpdatePlaylistDto, userId: number) {
    const playlist = await this.findOwned(id, userId);

    if (dto.name) playlist.name = dto.name;

    if (dto.songIdsToAdd?.length) {
      const songsToAdd = await this.songRepository.findBy({ id: In(dto.songIdsToAdd) });
      const missingIds = dto.songIdsToAdd.filter((sid) => !songsToAdd.some((song) => song.id === sid));
      if (missingIds.length > 0) {
        throw new BadRequestException(`Songs not found: ${missingIds.join(', ')}`);
      }
      const existing = new Set(playlist.songs.map((song) => song.id));
      playlist.songs.push(...songsToAdd.filter((song) => !existing.has(song.id)));
    }

    if (dto.songIdsToRemove?.length) {
      playlist.songs = playlist.songs.filter((song) => !dto.songIdsToRemove.includes(song.id));
    }

    playlist.updatedAt = new Date();
    return this.playlistRepository.save(playlist);
  }

  async remove(id: number, userId: number) {
    await this.playlistRepository.remove(await this.findOwned(id, userId));
  }
}
