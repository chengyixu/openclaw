import { dockerExec, header, success, warn, color, c } from '../utils';

export function clean(): void {
  header('Docker Cleanup');

  // 1. Remove stopped containers
  try {
    const stopped = dockerExec('ps -a -q --filter "status=exited" --filter "status=dead"');
    if (stopped) {
      const ids = stopped.split('\n').filter(Boolean);
      console.log(color(c.yellow, `  Removing ${ids.length} stopped container(s)...`));
      dockerExec(`rm ${ids.join(' ')}`);
      success(`Removed ${ids.length} stopped container(s)`);
    } else {
      success('No stopped containers to remove');
    }
  } catch {
    success('No stopped containers to remove');
  }

  // 2. Remove dangling images
  try {
    const dangling = dockerExec('images -q --filter "dangling=true"');
    if (dangling) {
      const ids = dangling.split('\n').filter(Boolean);
      console.log(color(c.yellow, `  Removing ${ids.length} dangling image(s)...`));
      try {
        dockerExec(`rmi ${ids.join(' ')}`);
        success(`Removed ${ids.length} dangling image(s)`);
      } catch {
        warn('Some dangling images could not be removed (may be in use)');
      }
    } else {
      success('No dangling images to remove');
    }
  } catch {
    success('No dangling images to remove');
  }

  // 3. Remove unused volumes
  try {
    const volumes = dockerExec('volume ls -q --filter "dangling=true"');
    if (volumes) {
      const ids = volumes.split('\n').filter(Boolean);
      console.log(color(c.yellow, `  Removing ${ids.length} unused volume(s)...`));
      dockerExec(`volume rm ${ids.join(' ')}`);
      success(`Removed ${ids.length} unused volume(s)`);
    } else {
      success('No unused volumes to remove');
    }
  } catch {
    success('No unused volumes to remove');
  }

  // 4. Remove build cache
  try {
    const cacheOutput = dockerExec('builder prune -f 2>&1');
    if (cacheOutput) {
      success('Build cache pruned');
    }
  } catch {
    // builder prune not available on older Docker versions
  }

  // 5. Remove unused networks (except defaults)
  try {
    const networks = dockerExec('network ls --filter "type=custom" -q');
    if (networks) {
      const ids = networks.split('\n').filter(Boolean);
      let removed = 0;
      for (const id of ids) {
        try {
          dockerExec(`network rm ${id}`);
          removed++;
        } catch {
          // network in use, skip
        }
      }
      if (removed > 0) {
        success(`Removed ${removed} unused network(s)`);
      } else {
        success('No unused networks to remove');
      }
    }
  } catch {
    // ignore
  }

  console.log();
  console.log(color(c.bold + c.green, '  Cleanup complete!'));
  console.log();
}
