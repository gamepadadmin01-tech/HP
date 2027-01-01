#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/socket.h>
#include <arpa/inet.h>
static double ms(){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return t.tv_sec*1e3+t.tv_nsec/1e6;}
// dq <router> <seconds>: asks the router's name server the same question again and again, prints the answer times
int main(int c,char**v){unsigned char q[]={0,1,1,0,0,1,0,0,0,0,0,0,6,'g','o','o','g','l','e',3,'c','o','m',0,0,1,0,1},b[600];int f=socket(AF_INET,SOCK_DGRAM,0);struct sockaddr_in a={0};a.sin_family=AF_INET;a.sin_port=htons(53);inet_pton(AF_INET,v[1],&a.sin_addr);connect(f,(void*)&a,sizeof a);struct timeval o={0,300000};setsockopt(f,SOL_SOCKET,SO_RCVTIMEO,&o,sizeof o);double e=ms()+atoi(v[2])*1000;unsigned n=0;
 while(ms()<e){n++;q[0]=n>>8;q[1]=n;double t=ms();send(f,q,sizeof q,0);int k;do k=recv(f,b,600,0);while(k>0&&(b[0]!=q[0]||b[1]!=q[1]));printf("%.2f %.2f\n",t,k>0?ms()-t:-1.0);usleep(23000);}return 0;}
