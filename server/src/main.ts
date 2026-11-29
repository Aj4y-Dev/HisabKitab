// Must run before any other import touches Date/pg — forces this
// process's system timezone to UTC. node-postgres formats an outgoing
// JS Date parameter bound to a `timestamp without time zone` column
// using the PROCESS's local timezone (confirmed empirically: on this
// sandbox, Asia/Kathmandu, UTC+5:45 — the exact root cause of the
// earlier 5h45m timestamp bug for any naive column whose value was set
// from application code rather than a DB DEFAULT). Every remaining
// timestamp column is now timestamptz (immune to this regardless), but
// this closes the loop for display/logging and defends against a
// future naive column being added by mistake.
process.env.TZ = 'UTC';

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

const SWAGGER_PATH = 'api/docs';

/**
 * Basic-auth gate in front of the Swagger routes only — used when Swagger
 * is explicitly enabled in production (SWAGGER_ENABLED=true). Requires
 * SWAGGER_USER/SWAGGER_PASSWORD; refuses to enable Swagger in production
 * without them rather than silently serving the API schema unprotected.
 */
function swaggerBasicAuth(username: string, password: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const reject = () => {
      res.setHeader('WWW-Authenticate', 'Basic realm="Swagger"');
      res.status(401).send('Authentication required');
    };

    if (!header?.startsWith('Basic ')) {
      return reject();
    }

    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const separatorIndex = decoded.indexOf(':');
    const user = decoded.slice(0, separatorIndex);
    const pass = decoded.slice(separatorIndex + 1);

    if (user !== username || pass !== password) {
      return reject();
    }

    next();
  };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.getHttpAdapter().getInstance().set('trust proxy', 1); // trust first hop (your reverse proxy) — without this, x-forwarded-for is ignored and req.ip is wrong in production

  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.enableCors({
    origin: 'http://localhost:3000',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true, // Allow cookies to be sent
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const swaggerEnabled =
    !isProduction || process.env.SWAGGER_ENABLED === 'true';

  if (swaggerEnabled) {
    if (isProduction) {
      const swaggerUser = process.env.SWAGGER_USER;
      const swaggerPassword = process.env.SWAGGER_PASSWORD;
      if (!swaggerUser || !swaggerPassword) {
        throw new Error(
          'SWAGGER_ENABLED=true in production requires SWAGGER_USER and SWAGGER_PASSWORD to be set.',
        );
      }
      const auth = swaggerBasicAuth(swaggerUser, swaggerPassword);
      app.use(`/${SWAGGER_PATH}`, auth);
      app.use(`/${SWAGGER_PATH}-json`, auth);
    }

    const config = new DocumentBuilder()
      .setTitle('HisabKitab API')
      .setDescription(
        'API documentation for the HisabKitab shop-management backend',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('refreshToken')
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(SWAGGER_PATH, app, document);
  }

  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();
