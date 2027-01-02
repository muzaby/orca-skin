// Linux의 Node를 Windows처럼 약 15.6 ms 눈금에서만 타이머가 깨어나게 한다 (0378 plan §19).
// 몇 밀리초의 차례에 기대는 시험과 그런 시험만 잡던 변이를 Windows 러너 없이 찾는 데 쓴다.
//
//   gcc -shared -fPIC -O2 -o /tmp/coarse-timer.so coarse-timer.c -ldl
//   cd app && LD_PRELOAD=/tmp/coarse-timer.so node node_modules/vitest/vitest.mjs run <시험 파일>
//
// 이벤트 루프가 기다리는 시간만 눈금까지 늘린다. 입출력은 그대로 바로 깨운다.
#define _GNU_SOURCE
#include <dlfcn.h>
#include <signal.h>
#include <sys/epoll.h>
#include <time.h>

static const long long TICK = 15625; // us

static int until_tick(int timeout) {
  if (timeout <= 0) return timeout;
  struct timespec t;
  clock_gettime(CLOCK_MONOTONIC, &t);
  long long now = t.tv_sec * 1000000LL + t.tv_nsec / 1000;
  long long end = (now + timeout * 1000LL + TICK - 1) / TICK * TICK;
  return (int)((end - now + 999) / 1000);
}

int epoll_pwait(int fd, struct epoll_event *events, int count, int timeout, const sigset_t *mask) {
  static int (*real)(int, struct epoll_event *, int, int, const sigset_t *);
  if (!real) real = dlsym(RTLD_NEXT, "epoll_pwait");
  return real(fd, events, count, until_tick(timeout), mask);
}

int epoll_wait(int fd, struct epoll_event *events, int count, int timeout) {
  static int (*real)(int, struct epoll_event *, int, int);
  if (!real) real = dlsym(RTLD_NEXT, "epoll_wait");
  return real(fd, events, count, until_tick(timeout));
}
