#include <stdio.h>
#include <errno.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <time.h>
#include <unistd.h>
#include <sys/socket.h>
#include <arpa/inet.h>
// us <ip> <seconds> <gap us> : 6 streams in turn, each packet = 'V' id 0 0 seq32 mono64 (+pad)
int main(int c,char**v){int tos[]={0xB8,0,0,0,0,0},pr[]={6,0,0,0,0,0},len[]={20,20,20,20,200,20},rd[]={0,0,0,0,0,1},f[6];struct sockaddr_in a={0};a.sin_family=AF_INET;a.sin_port=htons(7777);inet_pton(AF_INET,v[1],&a.sin_addr);
 for(int i=0;i<6;i++){f[i]=socket(AF_INET,SOCK_DGRAM,0);if(tos[i])setsockopt(f[i],IPPROTO_IP,IP_TOS,&tos[i],4);if(pr[i])setsockopt(f[i],SOL_SOCKET,SO_PRIORITY,&pr[i],4);struct sockaddr_in m={0};m.sin_family=AF_INET;m.sin_port=htons(45100+i);bind(f[i],(void*)&m,sizeof m);connect(f[i],(void*)&a,sizeof a);if(i==2){int one=1;setsockopt(f[i],SOL_SOCKET,11,&one,4);}}
 struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);long s0=t.tv_sec;unsigned char b[256];uint32_t n=0;int only=c>4?atoi(v[4]):-1;
 while(t.tv_sec-s0<atoi(v[2])){for(int i=0;i<6;i++){if(only>=0&&i!=only)continue;clock_gettime(CLOCK_MONOTONIC,&t);uint64_t k=t.tv_sec*1000000000ULL+t.tv_nsec;memset(b,0,256);b[0]='V';b[1]=i;memcpy(b+4,&n,4);memcpy(b+8,&k,8);{static int ok,bad;if(send(f[i],b,i==3?20+(n%40):len[i],MSG_DONTWAIT)<0){if(bad++<4)printf("send %d: %s\n",i,strerror(errno));}else if(ok++==0)printf("first ok\n");fflush(stdout);}usleep(atoi(v[3])/(only>=0?1:6));}n++;}
 return 0;}
