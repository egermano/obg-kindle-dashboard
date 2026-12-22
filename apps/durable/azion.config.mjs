const name = 'obg-kindle-dashboard-state'

export default {
  version: 4,
  build: {
    preset: 'typescript',
    entry: 'src/worker.ts',
    bundler: 'esbuild',
    polyfills: false,
    // Bundle the native module itself, not the CLI's default-handler wrapper:
    // that wrapper drops the named DashboardObject export required by the runtime.
    extend(config) {
      // The current Azion builder reuses baseConfig after extend: mutate it.
      return Object.assign(config, {
        entryPoints: { worker: 'src/worker.ts' },
        outdir: '.edge/functions',
        format: 'esm',
        platform: 'neutral',
        mainFields: ['module', 'main'],
        external: [...(config.external ?? []), 'azion:*', 'node:*'],
        metafile: true,
        plugins: [
          ...(config.plugins ?? []),
          {
            name: 'verify-native-state-entry',
            setup(build) {
              build.onEnd((result) => {
                if (result.errors.length) return
                const output =
                  result.metafile?.outputs['.edge/functions/worker.js']
                if (
                  !output?.exports.includes('DashboardObject') ||
                  !output.exports.includes('default') ||
                  !output.imports.some(
                    (entry) =>
                      entry.path === 'azion:durable_objects' && entry.external
                  )
                ) {
                  return {
                    errors: [
                      {
                        text: 'Native State entry must retain DashboardObject, default handler and azion:durable_objects'
                      }
                    ]
                  }
                }
              })
            }
          }
        ]
      })
    }
  },
  functions: [{ name, path: './functions/worker.js' }],
  applications: [
    {
      name,
      rules: {
        request: [
          {
            name: 'Execute State Function',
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
            behaviors: [{ type: 'run_function', attributes: { value: name } }]
          }
        ]
      },
      functionsInstances: [{ name, ref: name }]
    }
  ],
  workloads: [
    {
      name,
      active: true,
      infrastructure: 1,
      deployments: [
        {
          name,
          current: true,
          active: true,
          strategy: { type: 'default', attributes: { application: name } }
        }
      ]
    }
  ]
}
