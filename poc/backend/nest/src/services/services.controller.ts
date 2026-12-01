import { Controller, Get } from '@nestjs/common';
import { catalog } from '../core/index.js';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';


@Controller('services')
export class ServicesController {
    @Get()
    @AllowAnonymous()
    catalogue() {
    return catalog;
    }
}

    