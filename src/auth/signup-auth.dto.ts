import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength } from "class-validator";

export class signupAuthDto{

    @IsEmail()
    email : string

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @MinLength(6)
    password: string;
    
    @IsString()
    @IsOptional()
    profilePic?: string;
}