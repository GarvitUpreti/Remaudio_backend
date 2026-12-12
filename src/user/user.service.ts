import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) {}

  // Internal only (signup flows). New users start with an empty library;
  // the frontend shows its own placeholder song until they upload one.
  async create(createUserDto: CreateUserDto) {
    if (await this.findByEmail(createUserDto.email)) {
      throw new BadRequestException('User with this email already exists');
    }

    const user = this.userRepository.create({
      name: createUserDto.name,
      email: createUserDto.email,
      password: await bcrypt.hash(createUserDto.password, 10),
      googleId: createUserDto.googleId,
      isGoogleUser: !!createUserDto.googleId,
      profilePic: createUserDto.profilePic,
    });
    const saved = await this.userRepository.save(user);
    return this.findById(saved.id); // re-read so the password hash isn't returned
  }

  async updateRefreshToken(userId: number, refreshToken: string | null) {
    await this.userRepository.update(userId, { refreshToken });
  }

  findById(id: number) {
    return this.userRepository.findOne({ where: { id } });
  }

  findByEmail(email: string) {
    return this.userRepository.findOne({ where: { email } });
  }

  // Secrets are select:false on the entity; only the auth flows ask for them.
  findByEmailWithPassword(email: string) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .getOne();
  }

  findByIdWithRefreshToken(id: number) {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.refreshToken')
      .where('user.id = :id', { id })
      .getOne();
  }

  async getProfile(id: number) {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(id: number, updateUserDto: UpdateUserDto) {
    const changes: Partial<User> = { updatedAt: new Date() };
    if (updateUserDto.name) changes.name = updateUserDto.name;
    if (updateUserDto.password) changes.password = await bcrypt.hash(updateUserDto.password, 10);

    await this.userRepository.update(id, changes);
    return this.getProfile(id);
  }
}
