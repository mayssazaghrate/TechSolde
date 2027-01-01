const ref = (name) => ({ $ref: '#/components/schemas/' + name })
const object = (properties) => ({
  type: 'object',
  required: Object.keys(properties),
  properties,
})
const string = { type: 'string' }
const id = { type: 'integer', minimum: 1 }
const credentials = {
  email: { type: 'string', format: 'email' },
  password: { type: 'string', minLength: 8, maxLength: 128 },
}
const name = { type: 'string', minLength: 1, maxLength: 80 }
const account = {
  name,
  email: credentials.email,
  roleId: id,
  active: { type: 'integer', enum: [0, 1] },
}
const schemas = {
  Login: object(credentials),
  Registration: object({ name, ...credentials }),
  NewUser: object({ name, ...credentials, roleId: id }),
  UpdateUser: object(account),
  UserStatus: object({ active: account.active }),
  User: object({ id, ...account, role: string }),
  Role: object({ id, name }),
  RoleInput: object({ name }),
  Session: object({ token: string, user: ref('User') }),
  Error: object({ error: string }),
}
const content = (schema) => ({ 'application/json': { schema } })
function operation(summary, result, input, status = 200, open = false) {
  const schema = result?.endsWith('[]')
    ? { type: 'array', items: ref(result.slice(0, -2)) }
    : ref(result)
  return {
    summary,
    security: open ? [] : [{ bearerAuth: [] }],
    requestBody: input
      ? { required: true, content: content(ref(input)) }
      : undefined,
    responses: {
      [status]: {
        description: summary,
        content: result ? content(schema) : undefined,
      },
      default: {
        description: 'Erreur de validation, accès, ressource ou conflit',
        content: content(ref('Error')),
      },
    },
  }
}
const paths = {
  '/api/auth/login': {
    post: operation(
      'Connexion, JWT valable une heure',
      'Session',
      'Login',
      200,
      true,
    ),
  },
  '/api/auth/register': {
    post: operation('Inscription client', 'User', 'Registration', 201, true),
  },
  '/api/auth/me': { get: operation('Compte connecté', 'User') },
}
for (const [path, type] of [
  ['users', 'User'],
  ['roles', 'Role'],
]) {
  const user = type === 'User'
  paths['/api/' + path] = {
    get: operation('Liste · admin', type + '[]'),
    post: operation(
      'Création · admin',
      type,
      user ? 'NewUser' : 'RoleInput',
      201,
    ),
  }
  paths['/api/' + path + '/{id}'] = {
    parameters: [{ name: 'id', in: 'path', required: true, schema: id }],
    get: operation('Détail · admin', type),
    put: operation(
      'Modification · admin',
      type,
      user ? 'UpdateUser' : 'RoleInput',
    ),
    delete: user
      ? operation('Suppression définitive du compte · admin', null, null, 204)
      : operation('Suppression du rôle libre · admin', null, null, 204),
  }
}
paths['/api/users/{id}'].patch = operation('Désactivation ou réactivation · admin', 'User', 'UserStatus')
export default {
  openapi: '3.0.3',
  info: { title: 'TechSolde · User Service', version: '1.0.0' },
  paths,
  components: {
    schemas,
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
}
