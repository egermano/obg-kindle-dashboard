/**
 * This file was automatically generated based on your preset configuration.
 *
 * For better type checking and IntelliSense:
 * 1. Install azion config as dev dependency:
 *    npm install -D @aziontech/config
 *
 * 2. Use defineConfig:
 *    import { defineConfig } from '@aziontech/config'
 *
 * 3. Replace the configuration with defineConfig:
 *    export default defineConfig({
 *      // Your configuration here
 *    })
 *
 * For more configuration options, visit:
 * https://github.com/aziontech/lib/tree/main/packages/config
 */

export default {
  version: 4,
  build: {
    preset: 'opennextjs',
    polyfills: true
  },
  storage: [
    {
      name: 'obg-kindle-dashboard',
      prefix: '20261210212807',
      dir: './.edge/assets',
      workloadsAccess: 'read_write'
    }
  ],
  connectors: [
    {
      name: 'obg-kindle-dashboard',
      active: true,
      type: 'storage',
      attributes: {
        bucket: 'obg-kindle-dashboard',
        prefix: '20261210212807'
      }
    }
  ],
  functions: [
    {
      name: 'obg-kindle-dashboard',
      path: './functions/worker.js',
      bindings: {
        storage: {
          bucket: 'obg-kindle-dashboard',
          prefix: '20261210212807'
        }
      }
    }
  ],
  applications: [
    {
      name: 'obg-kindle-dashboard',
      cache: [
        {
          name: 'obg-kindle-dashboard',
          browser: {
            maxAgeSeconds: 7200
          },
          edge: {
            maxAgeSeconds: 7200
          }
        }
      ],
      rules: {
        request: [
          {
            name: 'Set storage origin for all requests _next_static and set cache policy',
            description:
              'Serve Next.js static assets through edge connector and set cache policy',
            active: true,
            criteria: [
              [
                {
                  variable: '${uri}',
                  conditional: 'if',
                  operator: 'matches',
                  argument: '^/_next/static/'
                }
              ]
            ],
            behaviors: [
              {
                type: 'set_connector',
                attributes: {
                  value: 'obg-kindle-dashboard'
                }
              },
              {
                type: 'set_cache_policy',
                attributes: {
                  value: 'obg-kindle-dashboard'
                }
              },
              {
                type: 'deliver'
              }
            ]
          },
          {
            name: 'Deliver Static Assets and set cache policy',
            description:
              'Serve static assets through edge connector and set cache policy',
            active: true,
            criteria: [
              [
                {
                  variable: '${uri}',
                  conditional: 'if',
                  operator: 'matches',
                  argument:
                    '.(css|js|ttf|woff|woff2|pdf|svg|jpg|jpeg|gif|bmp|png|ico|mp4|json)$'
                }
              ]
            ],
            behaviors: [
              {
                type: 'set_connector',
                attributes: {
                  value: 'obg-kindle-dashboard'
                }
              },
              {
                type: 'set_cache_policy',
                attributes: {
                  value: 'obg-kindle-dashboard'
                }
              },
              {
                type: 'deliver'
              }
            ]
          },
          {
            name: 'Execute Function',
            description: 'Execute function for all requests',
            active: true,
            criteria: [
              [
                {
                  variable: '${uri}',
                  conditional: 'if',
                  operator: 'matches',
                  argument: '^/'
                }
              ]
            ],
            behaviors: [
              {
                type: 'run_function',
                attributes: {
                  value: 'obg-kindle-dashboard'
                }
              },
              {
                type: 'forward_cookies'
              }
            ]
          }
        ]
      },
      functionsInstances: [
        {
          name: 'obg-kindle-dashboard',
          ref: 'obg-kindle-dashboard'
        }
      ]
    }
  ],
  workloads: [
    {
      name: 'obg-kindle-dashboard',
      domains: ['obg-kindle-dashboard.azion.app'],
      active: true,
      infrastructure: 1,
      deployments: [
        {
          name: 'obg-kindle-dashboard',
          current: true,
          active: true,
          strategy: {
            type: 'default',
            attributes: {
              application: 'obg-kindle-dashboard'
            }
          }
        }
      ]
    }
  ]
}
